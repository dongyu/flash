// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'

import * as schema from '#/db/schema'
import { createAuthUser } from '#/lib/auth-users'
import { AuthorizationError } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import {
  createUserManagementService,
  UserManagementError,
} from '#/lib/user-management-service'
import {
  createUserWithAuth,
  listAvailableRolesWithAuth,
  listUsersWithAuth,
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
})
