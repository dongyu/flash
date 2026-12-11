import { asc, count, desc, eq, inArray } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '../db/schema.ts'
import { SYSTEM_ROLE_DEFINITIONS, isValidPermission } from './permissions.ts'
import type { Permission } from './permissions.ts'

export type AppDatabase =
  BetterSQLite3Database<typeof schema> | DrizzleD1Database<typeof schema>

type QueryableDb = BaseSQLiteDatabase<'async', unknown, typeof schema>

const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_-]{1,49}$/

export type RoleServiceErrorCode =
  'NOT_FOUND' | 'CONFLICT' | 'FORBIDDEN' | 'VALIDATION_ERROR'

export class RoleServiceError extends Error {
  readonly code: RoleServiceErrorCode
  readonly status: 400 | 403 | 404 | 409

  constructor(
    message: string,
    code: RoleServiceErrorCode,
    status: 400 | 403 | 404 | 409,
  ) {
    super(message)
    this.name = 'RoleServiceError'
    this.code = code
    this.status = status
  }
}

export interface RoleRecord {
  id: string
  code: string
  name: string
  description: string | null
  isSystem: boolean
  permissions: Array<Permission>
  createdAt: Date
  updatedAt: Date
}

export interface CreateRoleInput {
  code: string
  name: string
  description?: string | null
  permissions?: ReadonlyArray<string>
}

export interface UpdateRoleInput {
  code?: string
  name?: string
  description?: string | null
  permissions?: ReadonlyArray<string>
}

function normalizeRoleCode(code: string): string {
  const normalized = code.trim().toLowerCase()
  if (!ROLE_CODE_PATTERN.test(normalized)) {
    throw new RoleServiceError(
      '角色编码须为 2-50 位小写字母、数字、下划线或连字符，且以字母开头',
      'VALIDATION_ERROR',
      400,
    )
  }
  return normalized
}

function normalizeRoleName(name: string): string {
  const normalized = name.trim()
  if (!normalized) {
    throw new RoleServiceError('角色名称不能为空', 'VALIDATION_ERROR', 400)
  }
  return normalized
}

function normalizePermissions(
  permissions: ReadonlyArray<string> | undefined,
): Array<Permission> {
  if (!permissions) {
    return []
  }

  const seen = new Set<Permission>()
  for (const item of permissions) {
    if (!isValidPermission(item)) {
      throw new RoleServiceError(
        `未知权限标识：${item}`,
        'VALIDATION_ERROR',
        400,
      )
    }
    seen.add(item)
  }
  return Array.from(seen)
}

export function createRoleService(database: AppDatabase) {
  const db = database as unknown as QueryableDb

  async function hydrateRoles(
    rows: Array<typeof schema.role.$inferSelect>,
  ): Promise<Array<RoleRecord>> {
    if (rows.length === 0) {
      return []
    }

    const roleIds = rows.map((row) => row.id)
    const permRows = await db
      .select({
        roleId: schema.rolePermission.roleId,
        permission: schema.rolePermission.permission,
      })
      .from(schema.rolePermission)
      .where(inArray(schema.rolePermission.roleId, roleIds))
      .orderBy(asc(schema.rolePermission.createdAt))

    const permsByRoleId = new Map<string, Array<Permission>>()
    for (const row of permRows) {
      if (!isValidPermission(row.permission)) {
        continue
      }
      const list = permsByRoleId.get(row.roleId) ?? []
      list.push(row.permission)
      permsByRoleId.set(row.roleId, list)
    }

    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description ?? null,
      isSystem: row.isSystem,
      permissions: permsByRoleId.get(row.id) ?? [],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }))
  }

  async function listRoles(): Promise<Array<RoleRecord>> {
    const rows = await db
      .select()
      .from(schema.role)
      .orderBy(
        desc(schema.role.isSystem),
        asc(schema.role.createdAt),
        asc(schema.role.code),
      )

    return hydrateRoles(rows)
  }

  async function getRoleById(id: string): Promise<RoleRecord | null> {
    const rows = await db
      .select()
      .from(schema.role)
      .where(eq(schema.role.id, id))
      .limit(1)

    const hydrated = await hydrateRoles(rows)
    return hydrated.length > 0 ? hydrated[0] : null
  }

  async function getRoleByCode(code: string): Promise<RoleRecord | null> {
    const normalized = code.trim().toLowerCase()
    if (!normalized) {
      return null
    }

    const rows = await db
      .select()
      .from(schema.role)
      .where(eq(schema.role.code, normalized))
      .limit(1)

    const hydrated = await hydrateRoles(rows)
    return hydrated.length > 0 ? hydrated[0] : null
  }

  async function replaceRolePermissions(
    roleId: string,
    permissions: Array<Permission>,
  ): Promise<void> {
    await db
      .delete(schema.rolePermission)
      .where(eq(schema.rolePermission.roleId, roleId))

    if (permissions.length === 0) {
      return
    }

    await db.insert(schema.rolePermission).values(
      permissions.map((permission) => ({
        id: crypto.randomUUID(),
        roleId,
        permission,
      })),
    )
  }

  async function setRolePermissions(
    roleId: string,
    permissions: ReadonlyArray<string>,
  ): Promise<RoleRecord> {
    const existing = await getRoleById(roleId)
    if (!existing) {
      throw new RoleServiceError('角色不存在', 'NOT_FOUND', 404)
    }

    const normalized = normalizePermissions(permissions)
    await replaceRolePermissions(roleId, normalized)

    const updated = await getRoleById(roleId)
    if (!updated) {
      throw new RoleServiceError('角色不存在', 'NOT_FOUND', 404)
    }
    return updated
  }

  async function createRole(input: CreateRoleInput): Promise<RoleRecord> {
    const code = normalizeRoleCode(input.code)
    const name = normalizeRoleName(input.name)
    const permissions = normalizePermissions(input.permissions)
    const description =
      input.description === undefined || input.description === null
        ? null
        : input.description.trim() || null

    const existing = await getRoleByCode(code)
    if (existing) {
      throw new RoleServiceError(`角色编码 "${code}" 已存在`, 'CONFLICT', 409)
    }

    const id = crypto.randomUUID()
    await db.insert(schema.role).values({
      id,
      code,
      name,
      description,
      isSystem: false,
    })

    if (permissions.length > 0) {
      await replaceRolePermissions(id, permissions)
    }

    const created = await getRoleById(id)
    if (!created) {
      throw new RoleServiceError('角色创建失败', 'NOT_FOUND', 404)
    }
    return created
  }

  async function updateRole(
    id: string,
    input: UpdateRoleInput,
  ): Promise<RoleRecord> {
    const existing = await getRoleById(id)
    if (!existing) {
      throw new RoleServiceError('角色不存在', 'NOT_FOUND', 404)
    }

    let nextCode = existing.code
    if (input.code !== undefined) {
      const normalizedCode = normalizeRoleCode(input.code)
      if (existing.isSystem && normalizedCode !== existing.code) {
        throw new RoleServiceError('内置系统角色不可修改编码', 'FORBIDDEN', 403)
      }
      if (normalizedCode !== existing.code) {
        const conflict = await getRoleByCode(normalizedCode)
        if (conflict && conflict.id !== id) {
          throw new RoleServiceError(
            `角色编码 "${normalizedCode}" 已存在`,
            'CONFLICT',
            409,
          )
        }
        nextCode = normalizedCode
      }
    }

    const nextName =
      input.name !== undefined ? normalizeRoleName(input.name) : existing.name
    const nextDescription =
      input.description !== undefined
        ? input.description === null
          ? null
          : input.description.trim() || null
        : existing.description

    await db
      .update(schema.role)
      .set({
        code: nextCode,
        name: nextName,
        description: nextDescription,
      })
      .where(eq(schema.role.id, id))

    if (input.permissions !== undefined) {
      const normalizedPermissions = normalizePermissions(input.permissions)
      await replaceRolePermissions(id, normalizedPermissions)
    }

    const updated = await getRoleById(id)
    if (!updated) {
      throw new RoleServiceError('角色不存在', 'NOT_FOUND', 404)
    }
    return updated
  }

  async function deleteRole(id: string): Promise<void> {
    const existing = await getRoleById(id)
    if (!existing) {
      throw new RoleServiceError('角色不存在', 'NOT_FOUND', 404)
    }

    if (existing.isSystem) {
      throw new RoleServiceError('内置系统角色不可删除', 'FORBIDDEN', 403)
    }

    const [{ total }] = await db
      .select({ total: count() })
      .from(schema.user)
      .where(eq(schema.user.roleId, id))

    if (total > 0) {
      throw new RoleServiceError(
        '该角色仍有关联用户，无法删除',
        'CONFLICT',
        409,
      )
    }

    await db.delete(schema.role).where(eq(schema.role.id, id))
  }

  async function ensureSystemRole(
    definition: (typeof SYSTEM_ROLE_DEFINITIONS)[keyof typeof SYSTEM_ROLE_DEFINITIONS],
  ): Promise<RoleRecord> {
    const existing = await getRoleByCode(definition.code)
    let roleId: string

    if (!existing) {
      roleId = `role_${definition.code}`
      await db
        .insert(schema.role)
        .values({
          id: roleId,
          code: definition.code,
          name: definition.name,
          description: definition.description,
          isSystem: true,
        })
        .onConflictDoNothing()

      const reloaded = await getRoleByCode(definition.code)
      if (!reloaded) {
        throw new RoleServiceError(
          `初始化系统角色 "${definition.code}" 失败`,
          'NOT_FOUND',
          404,
        )
      }
      roleId = reloaded.id
    } else {
      roleId = existing.id
      if (!existing.isSystem) {
        await db
          .update(schema.role)
          .set({ isSystem: true })
          .where(eq(schema.role.id, roleId))
      }
    }

    if (definition.permissions.length > 0) {
      await db
        .insert(schema.rolePermission)
        .values(
          definition.permissions.map((permission) => ({
            id: crypto.randomUUID(),
            roleId,
            permission,
          })),
        )
        .onConflictDoNothing()
    }

    const resolved = await getRoleById(roleId)
    if (!resolved) {
      throw new RoleServiceError(
        `读取系统角色 "${definition.code}" 失败`,
        'NOT_FOUND',
        404,
      )
    }
    return resolved
  }

  async function ensureSystemRoles(): Promise<{
    admin: RoleRecord
    editor: RoleRecord
    user: RoleRecord
  }> {
    const admin = await ensureSystemRole(SYSTEM_ROLE_DEFINITIONS.admin)
    const editor = await ensureSystemRole(SYSTEM_ROLE_DEFINITIONS.editor)
    const user = await ensureSystemRole(SYSTEM_ROLE_DEFINITIONS.user)
    return { admin, editor, user }
  }

  return {
    listRoles,
    getRoleById,
    getRoleByCode,
    createRole,
    updateRole,
    setRolePermissions,
    deleteRole,
    ensureSystemRoles,
  }
}

export type RoleService = ReturnType<typeof createRoleService>
