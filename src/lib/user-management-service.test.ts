// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { createAuthUser } from '#/lib/auth-users'
import { AuthorizationError } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import { createUserManagementService } from '#/lib/user-management-service'
import {
  listAvailableRolesWithAuth,
  listUsersWithAuth,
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
})
