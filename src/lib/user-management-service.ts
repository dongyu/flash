import { and, asc, count, desc, eq, or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '../db/schema.ts'
import type { UserStatus } from '../db/schema.ts'
import { SYSTEM_ROLE_CODES } from './permissions.ts'
import { createRoleService } from './role-service.ts'
import type { AppDatabase } from './role-service.ts'

type QueryableDb = BaseSQLiteDatabase<'async', unknown, typeof schema>

export const DEFAULT_USER_PAGE_SIZE = 10
export const MAX_USER_PAGE_SIZE = 100

export interface UserRoleSummary {
  id: string
  code: string
  name: string
}

export interface UserListItem {
  id: string
  username: string | null
  name: string
  email: string
  phone: string | null
  image: string | null
  status: UserStatus
  role: UserRoleSummary | null
  createdAt: string
}

export interface ListUsersQuery {
  search?: string
  roleId?: string
  page?: number
  pageSize?: number
}

export interface ListUsersResult {
  items: Array<UserListItem>
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface AvailableRoleOption {
  id: string
  code: string
  name: string
  description: string | null
  isSystem: boolean
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

function normalizePositiveInt(
  value: number | undefined,
  fallback: number,
  max?: number,
): number {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback
  }
  const integer = Math.trunc(value)
  if (integer < 1) {
    return 1
  }
  if (max !== undefined && integer > max) {
    return max
  }
  return integer
}

export function createUserManagementService(database: AppDatabase) {
  const db = database as unknown as QueryableDb
  const roleService = createRoleService(database)

  async function listUsers(
    query: ListUsersQuery = {},
  ): Promise<ListUsersResult> {
    const page = normalizePositiveInt(query.page, 1)
    const pageSize = normalizePositiveInt(
      query.pageSize,
      DEFAULT_USER_PAGE_SIZE,
      MAX_USER_PAGE_SIZE,
    )
    const offset = (page - 1) * pageSize

    const conditions: Array<SQL> = []
    const trimmedSearch = query.search?.trim()
    if (trimmedSearch) {
      const pattern = `%${escapeLikePattern(trimmedSearch)}%`
      const searchCondition = or(
        sql`${schema.user.username} like ${pattern} escape '\\'`,
        sql`${schema.user.name} like ${pattern} escape '\\'`,
        sql`${schema.user.phone} like ${pattern} escape '\\'`,
      )
      if (searchCondition) {
        conditions.push(searchCondition)
      }
    }

    const trimmedRoleId = query.roleId?.trim()
    if (trimmedRoleId) {
      conditions.push(eq(schema.user.roleId, trimmedRoleId))
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const [{ total }] = await db
      .select({ total: count() })
      .from(schema.user)
      .where(whereClause)

    const rows = await db
      .select({
        id: schema.user.id,
        username: schema.user.username,
        name: schema.user.name,
        email: schema.user.email,
        phone: schema.user.phone,
        image: schema.user.image,
        status: schema.user.status,
        createdAt: schema.user.createdAt,
        roleId: schema.role.id,
        roleCode: schema.role.code,
        roleName: schema.role.name,
      })
      .from(schema.user)
      .leftJoin(schema.role, eq(schema.user.roleId, schema.role.id))
      .where(whereClause)
      .orderBy(desc(schema.user.createdAt), asc(schema.user.id))
      .limit(pageSize)
      .offset(offset)

    const items: Array<UserListItem> = rows.map((row) => ({
      id: row.id,
      username: row.username ?? null,
      name: row.name,
      email: row.email,
      phone: row.phone ?? null,
      image: row.image ?? null,
      status: row.status === 'disabled' ? 'disabled' : 'active',
      role:
        row.roleId && row.roleCode && row.roleName
          ? {
              id: row.roleId,
              code: row.roleCode,
              name: row.roleName,
            }
          : null,
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : new Date(row.createdAt).toISOString(),
    }))

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    }
  }

  async function listAvailableRoles(): Promise<Array<AvailableRoleOption>> {
    const roles = await roleService.listRoles()
    const builtInOrder: Record<string, number> = {
      [SYSTEM_ROLE_CODES.ADMIN]: 0,
      [SYSTEM_ROLE_CODES.USER]: 1,
    }

    return roles
      .filter(
        (role) =>
          role.isSystem &&
          Object.prototype.hasOwnProperty.call(builtInOrder, role.code),
      )
      .sort((a, b) => builtInOrder[a.code] - builtInOrder[b.code])
      .map((role) => ({
        id: role.id,
        code: role.code,
        name: role.name,
        description: role.description,
        isSystem: role.isSystem,
      }))
  }

  return {
    listUsers,
    listAvailableRoles,
  }
}

export type UserManagementService = ReturnType<
  typeof createUserManagementService
>
