// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'

import * as schema from '#/db/schema'
import {
  AccountSettingsError,
  createAccountSettingsService,
} from '#/lib/account-settings-service'
import {
  changeMyPasswordWithAuth,
  updateMyProfileWithAuth,
} from '#/lib/account-settings.server'
import { createAuthUser } from '#/lib/auth-users'
import { AuthorizationError, PERMISSIONS } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

async function signInAs(
  auth: ReturnType<typeof createTestAuthContext>['auth'],
  username: string,
  password: string,
): Promise<Headers> {
  const response = await auth.handler(
    new Request('http://localhost:3000/api/auth/sign-in/username', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
  )
  expect(response.status).toBe(200)
  const cookie = extractCookieHeader(response.headers.get('set-cookie'))
  return new Headers({ cookie })
}

describe('accountSettingsService & account-settings.server (profile)', () => {
  it('enforces authentication and account:manage permission for updateMyProfileWithAuth', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      await roleService.ensureSystemRoles()
      const readonlyRole = await roleService.createRole({
        code: 'viewer',
        name: '只读访客',
        permissions: [PERMISSIONS.USER_READ],
      })

      await createAuthUser({
        auth,
        db,
        username: 'viewer',
        password: 'Password123!',
        roleId: readonlyRole.id,
      })

      await expect(
        updateMyProfileWithAuth(
          new Headers(),
          { name: 'Anon', phone: null, image: null },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)

      const viewerHeaders = await signInAs(auth, 'viewer', 'Password123!')
      await expect(
        updateMyProfileWithAuth(
          viewerHeaders,
          { name: 'Viewer', phone: null, image: null },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)
    } finally {
      sqlite.close()
    }
  })

  it('updates current user name, phone, and managed avatar with cleanup and phone uniqueness', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()

      const alice = await createAuthUser({
        auth,
        db,
        username: 'alice',
        password: 'Password123!',
        name: 'Alice',
        phone: '13800138001',
        image: '/api/files/avatars/alice-old.png',
        roleId: user.id,
      })
      const bob = await createAuthUser({
        auth,
        db,
        username: 'bob',
        password: 'Password123!',
        name: 'Bob',
        phone: '13900139002',
        roleId: user.id,
      })

      const aliceHeaders = await signInAs(auth, 'alice', 'Password123!')
      const deleteStorageObject = vi.fn().mockResolvedValue(undefined)

      const updated = await updateMyProfileWithAuth(
        aliceHeaders,
        {
          name: '  Alice Chen  ',
          phone: ' 13800138001 ',
          image: '/api/files/avatars/alice-new.webp',
        },
        {
          db,
          auth,
          deleteStorageObject,
        },
      )

      expect(updated).toEqual({
        id: alice.id,
        username: 'alice',
        name: 'Alice Chen',
        email: 'alice@flash.local',
        phone: '13800138001',
        image: '/api/files/avatars/alice-new.webp',
        status: 'active',
        role: {
          id: user.id,
          code: 'user',
          name: '普通用户',
        },
      })
      expect(deleteStorageObject).toHaveBeenCalledTimes(1)
      expect(deleteStorageObject).toHaveBeenCalledWith('avatars/alice-old.png')

      await expect(
        updateMyProfileWithAuth(
          aliceHeaders,
          {
            name: 'Alice Chen',
            phone: '13900139002',
            image: '/api/files/avatars/alice-new.webp',
          },
          { db, auth, deleteStorageObject },
        ),
      ).rejects.toMatchObject({
        code: 'CONFLICT',
        status: 409,
        message: '该手机号已被其他用户使用',
      })

      await expect(
        updateMyProfileWithAuth(
          aliceHeaders,
          {
            name: 'Alice Chen',
            phone: '123456',
            image: null,
          },
          { db, auth, deleteStorageObject },
        ),
      ).rejects.toBeInstanceOf(AccountSettingsError)

      deleteStorageObject.mockRejectedValueOnce(new Error('R2 down'))
      const cleared = await updateMyProfileWithAuth(
        aliceHeaders,
        {
          name: 'Alice Final',
          phone: '   ',
          image: '  ',
        },
        { db, auth, deleteStorageObject },
      )

      expect(cleared.phone).toBeNull()
      expect(cleared.image).toBeNull()
      expect(deleteStorageObject).toHaveBeenCalledWith('avatars/alice-new.webp')

      const [bobRow] = await db
        .select()
        .from(schema.user)
        .where(eq(schema.user.id, bob.id))
      expect(bobRow.name).toBe('Bob')
      expect(bobRow.phone).toBe('13900139002')
    } finally {
      sqlite.close()
    }
  })

  it('rejects role, status, username, or target id tampering without altering privileged fields', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()

      const member = await createAuthUser({
        auth,
        db,
        username: 'member',
        password: 'Password123!',
        name: 'Member',
        roleId: user.id,
      })
      const other = await createAuthUser({
        auth,
        db,
        username: 'other',
        password: 'Password123!',
        name: 'Other',
        roleId: admin.id,
      })

      const memberHeaders = await signInAs(auth, 'member', 'Password123!')

      await expect(
        updateMyProfileWithAuth(
          memberHeaders,
          {
            name: 'Escalated',
            roleId: admin.id,
            status: 'disabled',
          } as unknown as Parameters<typeof updateMyProfileWithAuth>[1],
          { db, auth },
        ),
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
        status: 403,
      })

      const service = createAccountSettingsService(db, { auth })
      await expect(
        service.updateMyProfile(member.id, {
          name: 'Other User',
          id: other.id,
        } as unknown as Parameters<typeof service.updateMyProfile>[1]),
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
        status: 403,
      })

      const [memberRow] = await db
        .select()
        .from(schema.user)
        .where(eq(schema.user.id, member.id))
      expect(memberRow.name).toBe('Member')
      expect(memberRow.roleId).toBe(user.id)
      expect(memberRow.status).toBe('active')

      const [otherRow] = await db
        .select()
        .from(schema.user)
        .where(eq(schema.user.id, other.id))
      expect(otherRow.name).toBe('Other')
    } finally {
      sqlite.close()
    }
  })
})

describe('accountSettingsService & account-settings.server (password)', () => {
  it('enforces authentication and account:manage permission for changeMyPasswordWithAuth', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      await roleService.ensureSystemRoles()
      const readonlyRole = await roleService.createRole({
        code: 'viewer',
        name: '只读访客',
        permissions: [PERMISSIONS.USER_READ],
      })

      await createAuthUser({
        auth,
        db,
        username: 'viewer',
        password: 'Password123!',
        roleId: readonlyRole.id,
      })

      await expect(
        changeMyPasswordWithAuth(
          new Headers(),
          {
            currentPassword: 'Password123!',
            newPassword: 'NewPassword123!',
            confirmPassword: 'NewPassword123!',
          },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)

      const viewerHeaders = await signInAs(auth, 'viewer', 'Password123!')
      await expect(
        changeMyPasswordWithAuth(
          viewerHeaders,
          {
            currentPassword: 'Password123!',
            newPassword: 'NewPassword123!',
            confirmPassword: 'NewPassword123!',
          },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)
    } finally {
      sqlite.close()
    }
  })

  it('verifies currentPassword, validates newPassword length and confirmation match, and updates password immediately', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()

      const alice = await createAuthUser({
        auth,
        db,
        username: 'alice',
        password: 'OldPassword123!',
        roleId: user.id,
      })

      const aliceHeaders = await signInAs(auth, 'alice', 'OldPassword123!')

      await expect(
        changeMyPasswordWithAuth(
          aliceHeaders,
          {
            currentPassword: 'WrongPassword123!',
            newPassword: 'NewPassword123!',
            confirmPassword: 'NewPassword123!',
          },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        code: 'INVALID_PASSWORD',
        status: 400,
        message: '原密码错误',
      })

      await expect(
        changeMyPasswordWithAuth(
          aliceHeaders,
          {
            currentPassword: 'OldPassword123!',
            newPassword: 'short',
            confirmPassword: 'short',
          },
          { db, auth },
        ),
      ).rejects.toBeInstanceOf(AccountSettingsError)

      await expect(
        changeMyPasswordWithAuth(
          aliceHeaders,
          {
            currentPassword: 'OldPassword123!',
            newPassword: 'NewPassword123!',
            confirmPassword: 'MismatchPassword123!',
          },
          { db, auth },
        ),
      ).rejects.toBeInstanceOf(AccountSettingsError)

      await expect(
        changeMyPasswordWithAuth(
          aliceHeaders,
          {
            currentPassword: 'OldPassword123!',
            newPassword: 'NewPassword123!',
            confirmPassword: 'NewPassword123!',
            roleId: 'role_admin',
          } as unknown as Parameters<typeof changeMyPasswordWithAuth>[1],
          { db, auth },
        ),
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
        status: 403,
      })

      const result = await changeMyPasswordWithAuth(
        aliceHeaders,
        {
          currentPassword: 'OldPassword123!',
          newPassword: 'NewPassword123!',
          confirmPassword: 'NewPassword123!',
        },
        { db, auth },
      )
      expect(result).toEqual({ status: true })

      const oldLogin = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'alice',
            password: 'OldPassword123!',
          }),
        }),
      )
      expect(oldLogin.status).toBe(401)

      const newLogin = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'alice',
            password: 'NewPassword123!',
          }),
        }),
      )
      expect(newLogin.status).toBe(200)

      const [aliceRow] = await db
        .select()
        .from(schema.user)
        .where(eq(schema.user.id, alice.id))
      expect(aliceRow.roleId).toBe(user.id)
      expect(aliceRow.status).toBe('active')
    } finally {
      sqlite.close()
    }
  })
})
