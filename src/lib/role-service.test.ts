// @vitest-environment node
import { resolve } from 'node:path'
import Database from 'better-sqlite3'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { ALL_PERMISSIONS, PERMISSIONS } from '#/lib/permissions'
import { RoleServiceError, createRoleService } from '#/lib/role-service'

function createMigratedSqliteDb() {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  const db = drizzle(sqlite, { schema })
  migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') })
  return { sqlite, db }
}

describe('roleService', () => {
  it('idempotently ensures system admin and user roles with built-in permissions', async () => {
    const { sqlite, db } = createMigratedSqliteDb()
    try {
      const roleService = createRoleService(db)

      const first = await roleService.ensureSystemRoles()
      expect(first.admin.code).toBe('admin')
      expect(first.admin.isSystem).toBe(true)
      expect(first.admin.permissions).toEqual(ALL_PERMISSIONS)
      expect(first.editor.code).toBe('editor')
      expect(first.editor.isSystem).toBe(true)
      expect(first.editor.permissions).toEqual([
        PERMISSIONS.CMS_READ,
        PERMISSIONS.CMS_WRITE,
        PERMISSIONS.CMS_MEDIA,
      ])
      expect(first.editor.permissions).not.toContain(PERMISSIONS.CMS_PUBLISH)
      expect(first.user.code).toBe('user')
      expect(first.user.isSystem).toBe(true)
      expect(first.user.permissions).toEqual([PERMISSIONS.ACCOUNT_MANAGE])

      const second = await roleService.ensureSystemRoles()
      expect(second.admin.id).toBe(first.admin.id)
      expect(second.editor.id).toBe(first.editor.id)
      expect(second.user.id).toBe(first.user.id)

      const roles = await roleService.listRoles()
      expect(roles).toHaveLength(3)
      expect(roles.map((r) => r.code)).toEqual(['admin', 'editor', 'user'])

      const fetchedAdmin = await roleService.getRoleByCode('admin')
      expect(fetchedAdmin?.permissions).toEqual(ALL_PERMISSIONS)
      const fetchedById = await roleService.getRoleById(first.user.id)
      expect(fetchedById?.code).toBe('user')
    } finally {
      sqlite.close()
    }
  })

  it('supports creating, updating, and assigning permissions for custom roles', async () => {
    const { sqlite, db } = createMigratedSqliteDb()
    try {
      const roleService = createRoleService(db)
      await roleService.ensureSystemRoles()

      const auditor = await roleService.createRole({
        code: 'auditor',
        name: '审计员',
        description: '只读查看用户与角色',
        permissions: [
          PERMISSIONS.ACCOUNT_MANAGE,
          PERMISSIONS.USER_READ,
          PERMISSIONS.USER_READ,
        ],
      })

      expect(auditor.isSystem).toBe(false)
      expect(auditor.code).toBe('auditor')
      expect(auditor.permissions).toEqual([
        PERMISSIONS.ACCOUNT_MANAGE,
        PERMISSIONS.USER_READ,
      ])

      const updated = await roleService.updateRole(auditor.id, {
        code: 'security_auditor',
        name: '安全审计员',
        description: null,
        permissions: [PERMISSIONS.USER_READ, PERMISSIONS.ROLE_READ],
      })

      expect(updated.code).toBe('security_auditor')
      expect(updated.name).toBe('安全审计员')
      expect(updated.description).toBeNull()
      expect(updated.permissions).toEqual([
        PERMISSIONS.USER_READ,
        PERMISSIONS.ROLE_READ,
      ])

      const withReplacedPerms = await roleService.setRolePermissions(
        auditor.id,
        [PERMISSIONS.ROLE_READ],
      )
      expect(withReplacedPerms.permissions).toEqual([PERMISSIONS.ROLE_READ])

      await expect(
        roleService.createRole({
          code: 'security_auditor',
          name: '重复角色',
        }),
      ).rejects.toThrowError(RoleServiceError)

      await expect(
        roleService.setRolePermissions(auditor.id, ['invalid:perm']),
      ).rejects.toThrowError(RoleServiceError)
    } finally {
      sqlite.close()
    }
  })

  it('protects system roles from code modification and deletion, and blocks deleting roles in use', async () => {
    const { sqlite, db } = createMigratedSqliteDb()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()

      await expect(
        roleService.updateRole(admin.id, { code: 'super_admin' }),
      ).rejects.toThrowError(RoleServiceError)

      await expect(roleService.deleteRole(admin.id)).rejects.toThrowError(
        RoleServiceError,
      )
      await expect(roleService.deleteRole(user.id)).rejects.toThrowError(
        RoleServiceError,
      )

      const updatedName = await roleService.updateRole(user.id, {
        name: '成员',
      })
      expect(updatedName.code).toBe('user')
      expect(updatedName.name).toBe('成员')

      const customRole = await roleService.createRole({
        code: 'operator',
        name: '运营人员',
        permissions: [PERMISSIONS.USER_READ],
      })

      await db.insert(schema.user).values({
        id: 'u-bound',
        name: 'Bound User',
        email: 'bound@flash.local',
        username: 'bound',
        roleId: customRole.id,
        status: 'active',
      })

      await expect(roleService.deleteRole(customRole.id)).rejects.toThrowError(
        RoleServiceError,
      )

      await db
        .update(schema.user)
        .set({ roleId: user.id })
        .where(eq(schema.user.id, 'u-bound'))

      await roleService.deleteRole(customRole.id)
      expect(await roleService.getRoleById(customRole.id)).toBeNull()
    } finally {
      sqlite.close()
    }
  })
})
