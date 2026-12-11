// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'

import * as schema from '#/db/schema'
import { getSessionFromHeaders } from '#/lib/auth-session.server'
import { createAuthUser } from '#/lib/auth-users'
import { AuthorizationError } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import {
  createUserManagementService,
  UserManagementError,
} from '#/lib/user-management-service'
import {
  createUserWithAuth,
  deleteUserWithAuth,
  exportUsersWithAuth,
  listAvailableRolesWithAuth,
  listUsersWithAuth,
  resetUserPasswordWithAuth,
  setUserStatusWithAuth,
  updateUserWithAuth,
} from '#/lib/user-management.server'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

describe('userManagementService', () => {
  it('lists users with role metadata, pagination, and deterministic ordering', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()
      const userService = createUserManagementService(db)

      const alice = await createAuthUser({
        auth,
        db,
        username: 'alice',
        password: 'Password123!',
        name: 'Alice Admin',
        phone: '13800138001',
        roleId: admin.id,
      })
      const bob = await createAuthUser({
        auth,
        db,
        username: 'bob',
        password: 'Password123!',
        name: 'Bob Member',
        phone: null,
        roleId: user.id,
      })
      const charlie = await createAuthUser({
        auth,
        db,
        username: 'charlie',
        password: 'Password123!',
        name: 'Charlie Disabled',
        phone: '13900139003',
        roleId: user.id,
        status: 'disabled',
      })

      await db
        .update(schema.user)
        .set({ createdAt: new Date('2026-01-01T00:00:00.000Z') })
        .where(eq(schema.user.id, alice.id))
      await db
        .update(schema.user)
        .set({ createdAt: new Date('2026-01-02T00:00:00.000Z') })
        .where(eq(schema.user.id, bob.id))
      await db
        .update(schema.user)
        .set({ createdAt: new Date('2026-01-03T00:00:00.000Z') })
        .where(eq(schema.user.id, charlie.id))

      const page1 = await userService.listUsers({ page: 1, pageSize: 2 })
      expect(page1.total).toBe(3)
      expect(page1.page).toBe(1)
      expect(page1.pageSize).toBe(2)
      expect(page1.totalPages).toBe(2)
      expect(page1.items.map((item) => item.username)).toEqual([
        'charlie',
        'bob',
      ])
      expect(page1.items[0]).toEqual({
        id: charlie.id,
        username: 'charlie',
        name: 'Charlie Disabled',
        email: 'charlie@flash.local',
        phone: '13900139003',
        image: null,
        status: 'disabled',
        role: {
          id: user.id,
          code: 'user',
          name: '普通用户',
        },
        createdAt: '2026-01-03T00:00:00.000Z',
      })
      expect(page1.items[1].phone).toBeNull()

      const page2 = await userService.listUsers({ page: 2, pageSize: 2 })
      expect(page2.total).toBe(3)
      expect(page2.page).toBe(2)
      expect(page2.totalPages).toBe(2)
      expect(page2.items.map((item) => item.username)).toEqual(['alice'])
      expect(page2.items[0].role).toEqual({
        id: admin.id,
        code: 'admin',
        name: '管理员',
      })
    } finally {
      sqlite.close()
    }
  })

  it('filters users by search keyword across username, name, and phone and by roleId', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()
      const userService = createUserManagementService(db)

      await createAuthUser({
        auth,
        db,
        username: 'admin_ops',
        password: 'Password123!',
        name: '张管理',
        phone: '13800001111',
        roleId: admin.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'li_user',
        password: 'Password123!',
        name: '李四',
        phone: '13912345678',
        roleId: user.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'wang_test',
        password: 'Password123!',
        name: '王50%五',
        phone: '13700002222',
        roleId: user.id,
      })

      const byUsername = await userService.listUsers({ search: 'ADMIN_OPS' })
      expect(byUsername.items.map((item) => item.username)).toEqual([
        'admin_ops',
      ])

      const byName = await userService.listUsers({ search: '  李四  ' })
      expect(byName.items.map((item) => item.username)).toEqual(['li_user'])

      const byPhone = await userService.listUsers({ search: '12345678' })
      expect(byPhone.items.map((item) => item.username)).toEqual(['li_user'])

      const byEscapedLike = await userService.listUsers({ search: '50%' })
      expect(byEscapedLike.items.map((item) => item.username)).toEqual([
        'wang_test',
      ])

      const byRole = await userService.listUsers({ roleId: admin.id })
      expect(byRole.items.map((item) => item.username)).toEqual(['admin_ops'])

      const combinedNoMatch = await userService.listUsers({
        search: '李四',
        roleId: admin.id,
      })
      expect(combinedNoMatch.total).toBe(0)
      expect(combinedNoMatch.totalPages).toBe(0)
      expect(combinedNoMatch.items).toEqual([])
    } finally {
      sqlite.close()
    }
  })

  it('lists only built-in admin and user roles in listAvailableRoles', async () => {
    const { sqlite, db } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      await roleService.ensureSystemRoles()
      await roleService.createRole({
        code: 'auditor',
        name: '审计员',
      })

      const userService = createUserManagementService(db)
      const roles = await userService.listAvailableRoles()

      expect(roles.map((r) => r.code)).toEqual(['admin', 'user'])
      expect(roles.every((r) => r.isSystem)).toBe(true)
    } finally {
      sqlite.close()
    }
  })

  it('enforces requirePermission(user:manage) on server handlers for unauthenticated, non-admin, disabled, and admin sessions', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()

      const adminUser = await createAuthUser({
        auth,
        db,
        username: 'admin_user',
        password: 'Password123!',
        name: '系统管理员',
        roleId: admin.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'normal_user',
        password: 'Password123!',
        name: '普通成员',
        roleId: user.id,
      })

      async function signInHeaders(username: string) {
        const response = await auth.handler(
          new Request('http://localhost:3000/api/auth/sign-in/username', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ username, password: 'Password123!' }),
          }),
        )
        const cookie = extractCookieHeader(response.headers.get('set-cookie'))
        return new Headers({ cookie })
      }

      await expect(
        listUsersWithAuth(new Headers(), {}, { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'UNAUTHORIZED',
        status: 401,
      })
      await expect(
        listAvailableRolesWithAuth(new Headers(), { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'UNAUTHORIZED',
        status: 401,
      })

      const normalHeaders = await signInHeaders('normal_user')
      await expect(
        listUsersWithAuth(normalHeaders, {}, { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'FORBIDDEN',
        status: 403,
      })
      await expect(
        listAvailableRolesWithAuth(normalHeaders, { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'FORBIDDEN',
        status: 403,
      })

      const adminHeaders = await signInHeaders('admin_user')
      const usersResult = await listUsersWithAuth(
        adminHeaders,
        { search: '普通成员', page: 1, pageSize: 10 },
        { db, auth },
      )
      expect(usersResult.total).toBe(1)
      expect(usersResult.items[0]?.username).toBe('normal_user')

      const rolesResult = await listAvailableRolesWithAuth(adminHeaders, {
        db,
        auth,
      })
      expect(rolesResult.map((r) => r.code)).toEqual(['admin', 'user'])

      await db
        .update(schema.user)
        .set({ status: 'disabled' })
        .where(eq(schema.user.id, adminUser.id))

      await expect(
        listUsersWithAuth(adminHeaders, {}, { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'UNAUTHORIZED',
        status: 401,
      })
    } finally {
      sqlite.close()
    }
  })

  it('creates a user with placeholder email, default name, nullable phone, and allows signing in', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()
      const userService = createUserManagementService(db, { auth })

      const created = await userService.createUser({
        username: '  New.User_01  ',
        password: 'Password123!',
        name: '   ',
        phone: '   ',
        roleId: user.id,
        image: '/api/files/avatars/avatar-1.png',
      })

      expect(created.username).toBe('new.user_01')
      expect(created.name).toBe('New.User_01')
      expect(created.email).toBe('new.user_01@flash.local')
      expect(created.phone).toBeNull()
      expect(created.image).toBe('/api/files/avatars/avatar-1.png')
      expect(created.status).toBe('active')
      expect(created.role).toEqual({
        id: user.id,
        code: 'user',
        name: '普通用户',
      })

      const second = await userService.createUser({
        username: 'second_user',
        password: 'Password123!',
        name: 'Second User',
        phone: '',
        roleId: user.id,
      })
      expect(second.phone).toBeNull()

      const signInResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'New.User_01',
            password: 'Password123!',
          }),
        }),
      )
      expect(signInResponse.status).toBe(200)
      const signInJson: { user?: { username?: string } } =
        await signInResponse.json()
      expect(signInJson.user?.username).toBe('new.user_01')
    } finally {
      sqlite.close()
    }
  })

  it('rejects duplicate usernames (case-insensitive), duplicate/invalid phones, short passwords, and non-built-in roles on create', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()
      const customRole = await roleService.createRole({
        code: 'auditor',
        name: '审计员',
      })
      const userService = createUserManagementService(db, { auth })

      await userService.createUser({
        username: 'Alice.Ops',
        password: 'Password123!',
        phone: '13800138000',
        roleId: user.id,
      })

      await expect(
        userService.createUser({
          username: 'alice.ops',
          password: 'Password123!',
          roleId: user.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'CONFLICT',
        status: 409,
      })

      await expect(
        userService.createUser({
          username: 'bob_ops',
          password: 'Password123!',
          phone: '13800138000',
          roleId: user.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'CONFLICT',
        status: 409,
      })

      await expect(
        userService.createUser({
          username: 'bob_ops',
          password: 'Password123!',
          phone: '12345678901',
          roleId: user.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'VALIDATION_ERROR',
        status: 400,
      })

      await expect(
        userService.createUser({
          username: 'bob_ops',
          password: 'short',
          roleId: user.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'VALIDATION_ERROR',
        status: 400,
      })

      await expect(
        userService.createUser({
          username: 'bob_ops',
          password: 'Password123!',
          roleId: customRole.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'VALIDATION_ERROR',
        status: 400,
      })
    } finally {
      sqlite.close()
    }
  })

  it('updates user fields while keeping username immutable and cleaning up old managed avatars', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()
      const deleteStorageObject = vi.fn().mockResolvedValue(undefined)
      const userService = createUserManagementService(db, {
        auth,
        deleteStorageObject,
        publicBaseUrl: 'https://cdn.example.com',
      })

      const target = await userService.createUser({
        username: 'Target_User',
        password: 'Password123!',
        name: 'Target Original',
        phone: '13800138001',
        roleId: user.id,
        image: '/api/files/avatars/old-avatar.png',
      })

      const updated = await userService.updateUser({
        id: target.id,
        name: 'Target Updated',
        phone: '',
        roleId: admin.id,
        image: 'https://cdn.example.com/avatars/new%20avatar.png',
        ...({ username: 'mutated_name' } as Record<string, unknown>),
      })

      expect(updated.username).toBe('target_user')
      expect(updated.name).toBe('Target Updated')
      expect(updated.phone).toBeNull()
      expect(updated.role?.id).toBe(admin.id)
      expect(updated.image).toBe(
        'https://cdn.example.com/avatars/new%20avatar.png',
      )
      expect(deleteStorageObject).toHaveBeenCalledTimes(1)
      expect(deleteStorageObject).toHaveBeenCalledWith('avatars/old-avatar.png')

      deleteStorageObject.mockRejectedValueOnce(
        new Error('R2 temporary outage'),
      )
      const cleared = await userService.updateUser({
        id: target.id,
        image: null,
      })
      expect(cleared.image).toBeNull()
      expect(deleteStorageObject).toHaveBeenCalledTimes(2)
      expect(deleteStorageObject).toHaveBeenLastCalledWith(
        'avatars/new avatar.png',
      )

      const withExternalImage = await userService.updateUser({
        id: target.id,
        image: 'https://external.example.com/avatars/ext.png',
      })
      expect(withExternalImage.image).toBe(
        'https://external.example.com/avatars/ext.png',
      )
      await userService.updateUser({
        id: target.id,
        image: null,
      })
      expect(deleteStorageObject).toHaveBeenCalledTimes(2)
    } finally {
      sqlite.close()
    }
  })

  it('prevents demoting the last active admin and enforces phone uniqueness on update', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()
      const userService = createUserManagementService(db, { auth })

      const onlyAdmin = await userService.createUser({
        username: 'only_admin',
        password: 'Password123!',
        phone: '13800138010',
        roleId: admin.id,
      })
      const member = await userService.createUser({
        username: 'member_one',
        password: 'Password123!',
        phone: '13800138011',
        roleId: user.id,
      })

      await expect(
        userService.updateUser({
          id: onlyAdmin.id,
          roleId: user.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'FORBIDDEN',
        status: 403,
      })

      await expect(
        userService.updateUser({
          id: member.id,
          phone: '13800138010',
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'CONFLICT',
        status: 409,
      })

      await expect(
        userService.updateUser({
          id: member.id,
          name: '   ',
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'VALIDATION_ERROR',
        status: 400,
      })

      const secondAdmin = await userService.createUser({
        username: 'second_admin',
        password: 'Password123!',
        roleId: admin.id,
      })
      const demoted = await userService.updateUser({
        id: secondAdmin.id,
        roleId: user.id,
      })
      expect(demoted.role?.code).toBe('user')
    } finally {
      sqlite.close()
    }
  })

  it('enforces user:manage permission on createUserWithAuth and updateUserWithAuth', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()

      await createAuthUser({
        auth,
        db,
        username: 'admin_actor',
        password: 'Password123!',
        roleId: admin.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'member_actor',
        password: 'Password123!',
        roleId: user.id,
      })

      async function signInHeaders(username: string) {
        const response = await auth.handler(
          new Request('http://localhost:3000/api/auth/sign-in/username', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ username, password: 'Password123!' }),
          }),
        )
        const cookie = extractCookieHeader(response.headers.get('set-cookie'))
        return new Headers({ cookie })
      }

      await expect(
        createUserWithAuth(
          new Headers(),
          {
            username: 'x_user',
            password: 'Password123!',
            roleId: user.id,
          },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'UNAUTHORIZED',
        status: 401,
      })

      const memberHeaders = await signInHeaders('member_actor')
      await expect(
        createUserWithAuth(
          memberHeaders,
          {
            username: 'x_user',
            password: 'Password123!',
            roleId: user.id,
          },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'FORBIDDEN',
        status: 403,
      })

      const adminHeaders = await signInHeaders('admin_actor')
      const created = await createUserWithAuth(
        adminHeaders,
        {
          username: 'managed_user',
          password: 'Password123!',
          roleId: user.id,
        },
        { db, auth },
      )
      expect(created.username).toBe('managed_user')

      await expect(
        updateUserWithAuth(
          memberHeaders,
          { id: created.id, name: 'Blocked' },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'FORBIDDEN',
        status: 403,
      })

      const updated = await updateUserWithAuth(
        adminHeaders,
        { id: created.id, name: 'Managed Updated' },
        { db, auth },
      )
      expect(updated.name).toBe('Managed Updated')
    } finally {
      sqlite.close()
    }
  })

  it('resets user password, revokes all active sessions, and requires the new password for sign-in', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()
      const userService = createUserManagementService(db, { auth })

      const target = await userService.createUser({
        username: 'reset_target',
        password: 'OldPassword123!',
        roleId: user.id,
      })

      async function signIn(password: string) {
        return auth.handler(
          new Request('http://localhost:3000/api/auth/sign-in/username', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ username: 'reset_target', password }),
          }),
        )
      }

      const sessionAResponse = await signIn('OldPassword123!')
      expect(sessionAResponse.status).toBe(200)
      const headersA = new Headers({
        cookie: extractCookieHeader(sessionAResponse.headers.get('set-cookie')),
      })

      const sessionBResponse = await signIn('OldPassword123!')
      expect(sessionBResponse.status).toBe(200)
      const headersB = new Headers({
        cookie: extractCookieHeader(sessionBResponse.headers.get('set-cookie')),
      })

      expect(await getSessionFromHeaders(headersA, auth)).not.toBeNull()
      expect(await getSessionFromHeaders(headersB, auth)).not.toBeNull()

      await expect(
        userService.resetUserPassword({ id: target.id, password: 'short' }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'VALIDATION_ERROR',
        status: 400,
      })

      await expect(
        userService.resetUserPassword({
          id: 'missing-user',
          password: 'NewPassword123!',
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'NOT_FOUND',
        status: 404,
      })

      await userService.resetUserPassword({
        id: target.id,
        password: 'NewPassword123!',
      })

      const remainingSessions = await db
        .select({ id: schema.session.id })
        .from(schema.session)
        .where(eq(schema.session.userId, target.id))
      expect(remainingSessions).toHaveLength(0)

      expect(await getSessionFromHeaders(headersA, auth)).toBeNull()
      expect(await getSessionFromHeaders(headersB, auth)).toBeNull()

      const oldSignIn = await signIn('OldPassword123!')
      expect(oldSignIn.status).toBe(401)

      const newSignIn = await signIn('NewPassword123!')
      expect(newSignIn.status).toBe(200)
    } finally {
      sqlite.close()
    }
  })

  it('disables and re-enables users, revoking sessions and blocking sign-in while enforcing self and last-admin guardrails', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()
      const userService = createUserManagementService(db, { auth })

      const onlyAdmin = await userService.createUser({
        username: 'primary_admin',
        password: 'Password123!',
        roleId: admin.id,
      })
      const member = await userService.createUser({
        username: 'member_status',
        password: 'Password123!',
        roleId: user.id,
      })

      async function signIn(username: string) {
        return auth.handler(
          new Request('http://localhost:3000/api/auth/sign-in/username', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ username, password: 'Password123!' }),
          }),
        )
      }

      const memberSignIn = await signIn('member_status')
      expect(memberSignIn.status).toBe(200)
      const memberHeaders = new Headers({
        cookie: extractCookieHeader(memberSignIn.headers.get('set-cookie')),
      })
      expect(await getSessionFromHeaders(memberHeaders, auth)).not.toBeNull()

      const disabledMember = await userService.setUserStatus({
        id: member.id,
        status: 'disabled',
        actorUserId: onlyAdmin.id,
      })
      expect(disabledMember.status).toBe('disabled')

      const memberSessions = await db
        .select({ id: schema.session.id })
        .from(schema.session)
        .where(eq(schema.session.userId, member.id))
      expect(memberSessions).toHaveLength(0)
      expect(await getSessionFromHeaders(memberHeaders, auth)).toBeNull()

      const blockedSignIn = await signIn('member_status')
      expect(blockedSignIn.status).toBe(403)

      const reEnabledMember = await userService.setUserStatus({
        id: member.id,
        status: 'active',
        actorUserId: onlyAdmin.id,
      })
      expect(reEnabledMember.status).toBe('active')

      const restoredSignIn = await signIn('member_status')
      expect(restoredSignIn.status).toBe(200)

      await expect(
        userService.setUserStatus({
          id: onlyAdmin.id,
          status: 'disabled',
          actorUserId: onlyAdmin.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'FORBIDDEN',
        status: 403,
      })

      await expect(
        userService.setUserStatus({
          id: onlyAdmin.id,
          status: 'disabled',
          actorUserId: member.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'FORBIDDEN',
        status: 403,
        message: '系统至少需要保留一名活跃管理员',
      })

      const secondAdmin = await userService.createUser({
        username: 'backup_admin',
        password: 'Password123!',
        roleId: admin.id,
      })
      const disabledSecondAdmin = await userService.setUserStatus({
        id: secondAdmin.id,
        status: 'disabled',
        actorUserId: onlyAdmin.id,
      })
      expect(disabledSecondAdmin.status).toBe('disabled')

      await expect(
        userService.setUserStatus({
          id: 'missing-user',
          status: 'disabled',
          actorUserId: onlyAdmin.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'NOT_FOUND',
        status: 404,
      })
    } finally {
      sqlite.close()
    }
  })

  it('deletes users, cleans up sessions, accounts, and managed avatars best-effort, while enforcing self and last-admin guardrails', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()
      const deleteStorageObject = vi.fn().mockResolvedValue(undefined)
      const userService = createUserManagementService(db, {
        auth,
        deleteStorageObject,
        publicBaseUrl: 'https://cdn.example.com',
      })

      const onlyAdmin = await userService.createUser({
        username: 'admin_keeper',
        password: 'Password123!',
        roleId: admin.id,
      })
      const deletableMember = await userService.createUser({
        username: 'deletable_member',
        password: 'Password123!',
        roleId: user.id,
        image: '/api/files/avatars/deletable.png',
      })

      const signInResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'deletable_member',
            password: 'Password123!',
          }),
        }),
      )
      expect(signInResponse.status).toBe(200)
      const memberHeaders = new Headers({
        cookie: extractCookieHeader(signInResponse.headers.get('set-cookie')),
      })
      expect(await getSessionFromHeaders(memberHeaders, auth)).not.toBeNull()

      await expect(
        userService.deleteUser({
          id: onlyAdmin.id,
          actorUserId: onlyAdmin.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'FORBIDDEN',
        status: 403,
      })

      await expect(
        userService.deleteUser({
          id: onlyAdmin.id,
          actorUserId: deletableMember.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'FORBIDDEN',
        status: 403,
        message: '系统至少需要保留一名活跃管理员',
      })

      const deletedResult = await userService.deleteUser({
        id: deletableMember.id,
        actorUserId: onlyAdmin.id,
      })
      expect(deletedResult).toEqual({ id: deletableMember.id, deleted: true })
      expect(deleteStorageObject).toHaveBeenCalledWith('avatars/deletable.png')

      expect(await getSessionFromHeaders(memberHeaders, auth)).toBeNull()
      expect(
        await db
          .select({ id: schema.user.id })
          .from(schema.user)
          .where(eq(schema.user.id, deletableMember.id)),
      ).toHaveLength(0)
      expect(
        await db
          .select({ id: schema.session.id })
          .from(schema.session)
          .where(eq(schema.session.userId, deletableMember.id)),
      ).toHaveLength(0)
      expect(
        await db
          .select({ id: schema.account.id })
          .from(schema.account)
          .where(eq(schema.account.userId, deletableMember.id)),
      ).toHaveLength(0)

      const secondAdmin = await userService.createUser({
        username: 'second_admin_del',
        password: 'Password123!',
        roleId: admin.id,
        image: 'https://cdn.example.com/avatars/admin2.png',
      })
      deleteStorageObject.mockRejectedValueOnce(new Error('R2 offline'))
      const deletedSecondAdmin = await userService.deleteUser({
        id: secondAdmin.id,
        actorUserId: onlyAdmin.id,
      })
      expect(deletedSecondAdmin).toEqual({ id: secondAdmin.id, deleted: true })

      await expect(
        userService.deleteUser({
          id: 'missing-user',
          actorUserId: onlyAdmin.id,
        }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'NOT_FOUND',
        status: 404,
      })
    } finally {
      sqlite.close()
    }
  })

  it('enforces user:manage permission and derives actorUserId from session on resetUserPasswordWithAuth, setUserStatusWithAuth, and deleteUserWithAuth', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()

      const adminActor = await createAuthUser({
        auth,
        db,
        username: 'admin_guard',
        password: 'Password123!',
        roleId: admin.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'member_guard',
        password: 'Password123!',
        roleId: user.id,
      })
      const targetUser = await createAuthUser({
        auth,
        db,
        username: 'target_guard',
        password: 'Password123!',
        roleId: user.id,
      })

      async function signInHeaders(
        username: string,
        password = 'Password123!',
      ) {
        const response = await auth.handler(
          new Request('http://localhost:3000/api/auth/sign-in/username', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ username, password }),
          }),
        )
        const cookie = extractCookieHeader(response.headers.get('set-cookie'))
        return new Headers({ cookie })
      }

      await expect(
        resetUserPasswordWithAuth(
          new Headers(),
          { id: targetUser.id, password: 'NewPassword123!' },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'UNAUTHORIZED',
        status: 401,
      })
      await expect(
        setUserStatusWithAuth(
          new Headers(),
          { id: targetUser.id, status: 'disabled' },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'UNAUTHORIZED',
        status: 401,
      })
      await expect(
        deleteUserWithAuth(new Headers(), { id: targetUser.id }, { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'UNAUTHORIZED',
        status: 401,
      })

      const memberHeaders = await signInHeaders('member_guard')
      await expect(
        resetUserPasswordWithAuth(
          memberHeaders,
          { id: targetUser.id, password: 'NewPassword123!' },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'FORBIDDEN',
        status: 403,
      })
      await expect(
        setUserStatusWithAuth(
          memberHeaders,
          { id: targetUser.id, status: 'disabled' },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'FORBIDDEN',
        status: 403,
      })
      await expect(
        deleteUserWithAuth(memberHeaders, { id: targetUser.id }, { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'FORBIDDEN',
        status: 403,
      })

      const adminHeaders = await signInHeaders('admin_guard')
      await expect(
        setUserStatusWithAuth(
          adminHeaders,
          { id: adminActor.id, status: 'disabled' },
          { db, auth },
        ),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'FORBIDDEN',
        status: 403,
        message: '不能禁用当前登录的本人账号',
      })
      await expect(
        deleteUserWithAuth(adminHeaders, { id: adminActor.id }, { db, auth }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'FORBIDDEN',
        status: 403,
        message: '不能删除当前登录的本人账号',
      })

      await resetUserPasswordWithAuth(
        adminHeaders,
        { id: targetUser.id, password: 'ChangedPass123!' },
        { db, auth },
      )
      const disabled = await setUserStatusWithAuth(
        adminHeaders,
        { id: targetUser.id, status: 'disabled' },
        { db, auth },
      )
      expect(disabled.status).toBe('disabled')

      const deleted = await deleteUserWithAuth(
        adminHeaders,
        { id: targetUser.id },
        { db, auth },
      )
      expect(deleted).toEqual({ id: targetUser.id, deleted: true })
    } finally {
      sqlite.close()
    }
  })

  it('exports matching users with search, roleId, selectedIds, maxRows limit, and auth checks', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()
      const userService = createUserManagementService(db)

      const alice = await createAuthUser({
        auth,
        db,
        username: 'export_alice',
        password: 'Password123!',
        name: 'Export Alice',
        phone: '13800138011',
        roleId: admin.id,
      })
      const bob = await createAuthUser({
        auth,
        db,
        username: 'export_bob',
        password: 'Password123!',
        name: 'Export Bob',
        phone: '13800138012',
        roleId: user.id,
      })
      const charlie = await createAuthUser({
        auth,
        db,
        username: 'export_charlie',
        password: 'Password123!',
        name: 'Export Charlie',
        phone: null,
        roleId: user.id,
        status: 'disabled',
      })

      await db
        .update(schema.user)
        .set({ createdAt: new Date('2026-01-01T00:00:00.000Z') })
        .where(eq(schema.user.id, alice.id))
      await db
        .update(schema.user)
        .set({ createdAt: new Date('2026-01-02T00:00:00.000Z') })
        .where(eq(schema.user.id, bob.id))
      await db
        .update(schema.user)
        .set({ createdAt: new Date('2026-01-03T00:00:00.000Z') })
        .where(eq(schema.user.id, charlie.id))

      const allExported = await userService.exportUsers()
      expect(allExported.map((item) => item.username)).toEqual([
        'export_charlie',
        'export_bob',
        'export_alice',
      ])

      const roleFiltered = await userService.exportUsers({ roleId: user.id })
      expect(roleFiltered.map((item) => item.username)).toEqual([
        'export_charlie',
        'export_bob',
      ])

      const selectedExported = await userService.exportUsers({
        selectedIds: [alice.id, charlie.id],
      })
      expect(selectedExported.map((item) => item.username)).toEqual([
        'export_charlie',
        'export_alice',
      ])

      await expect(
        userService.exportUsers({ maxRows: 2 }),
      ).rejects.toMatchObject({
        name: UserManagementError.name,
        code: 'VALIDATION_ERROR',
        status: 400,
      })

      const withinLimit = await userService.exportUsers({
        roleId: user.id,
        maxRows: 2,
      })
      expect(withinLimit).toHaveLength(2)

      await expect(
        exportUsersWithAuth(new Headers(), {}, { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'UNAUTHORIZED',
        status: 401,
      })

      const signInResponse = await auth.api.signInUsername({
        body: { username: 'export_bob', password: 'Password123!' },
        asResponse: true,
      })
      const memberHeaders = new Headers({
        cookie: extractCookieHeader(signInResponse.headers.get('set-cookie')),
      })
      await expect(
        exportUsersWithAuth(memberHeaders, {}, { db, auth }),
      ).rejects.toMatchObject({
        name: AuthorizationError.name,
        code: 'FORBIDDEN',
        status: 403,
      })

      const adminSignIn = await auth.api.signInUsername({
        body: { username: 'export_alice', password: 'Password123!' },
        asResponse: true,
      })
      const adminHeaders = new Headers({
        cookie: extractCookieHeader(adminSignIn.headers.get('set-cookie')),
      })
      const authedExport = await exportUsersWithAuth(
        adminHeaders,
        { search: 'export_bob' },
        { db, auth },
      )
      expect(authedExport.map((item) => item.username)).toEqual(['export_bob'])
    } finally {
      sqlite.close()
    }
  })
})
