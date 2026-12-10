import { and, asc, count, desc, eq, ne, or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '../db/schema.ts'
import type { UserStatus } from '../db/schema.ts'
import type { AuthInstance } from './auth-shared.ts'
import { buildPlaceholderEmail, createAuthUser } from './auth-users.ts'
import { SYSTEM_ROLE_CODES } from './permissions.ts'
import { createRoleService } from './role-service.ts'
import type { AppDatabase } from './role-service.ts'
import { extractManagedStorageKey } from './storage-shared.ts'
import {
  normalizeOptionalString,
  optionalPhoneSchema,
  passwordSchema,
  requiredNameSchema,
  userStatusSchema,
  usernameSchema,
} from './user-validation.ts'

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

export type UserManagementErrorCode =
  'VALIDATION_ERROR' | 'CONFLICT' | 'NOT_FOUND' | 'FORBIDDEN'

export class UserManagementError extends Error {
  readonly code: UserManagementErrorCode
  readonly status: 400 | 403 | 404 | 409

  constructor(
    message: string,
    code: UserManagementErrorCode,
    status: 400 | 403 | 404 | 409,
  ) {
    super(message)
    this.name = 'UserManagementError'
    this.code = code
    this.status = status
  }
}

export interface CreateUserInput {
  username: string
  password: string
  name?: string | null
  phone?: string | null
  roleId: string
  image?: string | null
}

export interface UpdateUserInput {
  id: string
  name?: string
  phone?: string | null
  roleId?: string
  image?: string | null
}

export interface ResetUserPasswordInput {
  id: string
  password: string
}

export interface SetUserStatusInput {
  id: string
  status: UserStatus
  actorUserId?: string
}

export interface DeleteUserInput {
  id: string
  actorUserId?: string
}

export interface DeleteUserResult {
  id: string
  deleted: true
}

export interface UserManagementServiceDeps {
  auth?: AuthInstance
  deleteStorageObject?: (key: string) => Promise<void>
  publicBaseUrl?: string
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

const userSelectFields = {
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
}

type UserJoinRow = {
  id: string
  username: string | null
  name: string
  email: string
  phone: string | null
  image: string | null
  status: UserStatus
  createdAt: Date | number | string
  roleId: string | null
  roleCode: string | null
  roleName: string | null
}

function toUserListItem(row: UserJoinRow): UserListItem {
  return {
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
  }
}

function validateAndNormalizePhone(
  rawPhone: string | null | undefined,
): string | null {
  const normalized = normalizeOptionalString(rawPhone)
  const parsed = optionalPhoneSchema.safeParse(normalized)
  if (!parsed.success) {
    throw new UserManagementError(
      parsed.error.issues[0]?.message ?? '请输入有效的中国大陆手机号',
      'VALIDATION_ERROR',
      400,
    )
  }
  return normalized
}

export function createUserManagementService(
  database: AppDatabase,
  deps: UserManagementServiceDeps = {},
) {
  const db = database as unknown as QueryableDb
  const roleService = createRoleService(database)

  async function getUserListItemById(id: string): Promise<UserListItem | null> {
    const rows = await db
      .select(userSelectFields)
      .from(schema.user)
      .leftJoin(schema.role, eq(schema.user.roleId, schema.role.id))
      .where(eq(schema.user.id, id))
      .limit(1)

    return rows.length > 0 ? toUserListItem(rows[0]) : null
  }

  async function ensureBuiltInRole(
    roleId: string,
  ): Promise<AvailableRoleOption> {
    const trimmed = roleId.trim()
    const availableRoles = await listAvailableRoles()
    const matched = availableRoles.find((role) => role.id === trimmed)
    if (!matched) {
      throw new UserManagementError(
        '请选择有效的内置角色',
        'VALIDATION_ERROR',
        400,
      )
    }
    return matched
  }

  async function ensurePhoneAvailable(
    phone: string | null,
    excludeUserId?: string,
  ): Promise<void> {
    if (!phone) {
      return
    }
    const condition = excludeUserId
      ? and(eq(schema.user.phone, phone), ne(schema.user.id, excludeUserId))
      : eq(schema.user.phone, phone)

    const existing = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(condition)
      .limit(1)

    if (existing.length > 0) {
      throw new UserManagementError('该手机号已被其他用户使用', 'CONFLICT', 409)
    }
  }

  async function resolveUniquePlaceholderEmail(
    normalizedUsername: string,
  ): Promise<string> {
    const candidate = buildPlaceholderEmail(normalizedUsername)
    const existing = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(sql`lower(${schema.user.email}) = ${candidate}`)
      .limit(1)

    if (existing.length === 0) {
      return candidate
    }
    return `${normalizedUsername}.${crypto.randomUUID().slice(0, 8)}@flash.local`
  }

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
      .select(userSelectFields)
      .from(schema.user)
      .leftJoin(schema.role, eq(schema.user.roleId, schema.role.id))
      .where(whereClause)
      .orderBy(desc(schema.user.createdAt), asc(schema.user.id))
      .limit(pageSize)
      .offset(offset)

    const items = rows.map(toUserListItem)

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

  async function createUser(input: CreateUserInput): Promise<UserListItem> {
    if (!deps.auth) {
      throw new Error('Auth instance is required to create users')
    }

    const parsedUsername = usernameSchema.safeParse(input.username)
    if (!parsedUsername.success) {
      throw new UserManagementError(
        parsedUsername.error.issues[0]?.message ?? '账号格式不正确',
        'VALIDATION_ERROR',
        400,
      )
    }
    const displayUsername = parsedUsername.data
    const normalizedUsername = displayUsername.toLowerCase()

    const parsedPassword = passwordSchema.safeParse(input.password)
    if (!parsedPassword.success) {
      throw new UserManagementError(
        parsedPassword.error.issues[0]?.message ?? '密码格式不正确',
        'VALIDATION_ERROR',
        400,
      )
    }

    const phone = validateAndNormalizePhone(input.phone)
    const image = normalizeOptionalString(input.image)
    const name = normalizeOptionalString(input.name) ?? displayUsername
    const role = await ensureBuiltInRole(input.roleId)

    const existingUsername = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(sql`lower(${schema.user.username}) = ${normalizedUsername}`)
      .limit(1)

    if (existingUsername.length > 0) {
      throw new UserManagementError('该账号已存在', 'CONFLICT', 409)
    }

    await ensurePhoneAvailable(phone)
    const placeholderEmail =
      await resolveUniquePlaceholderEmail(normalizedUsername)

    const createdUser = await createAuthUser({
      auth: deps.auth,
      db: database,
      username: displayUsername,
      password: parsedPassword.data,
      name,
      email: placeholderEmail,
      phone,
      image,
      roleId: role.id,
    })

    const item = await getUserListItemById(createdUser.id)
    if (!item) {
      throw new UserManagementError('创建用户失败', 'NOT_FOUND', 404)
    }
    return item
  }

  async function countActiveAdmins(): Promise<number> {
    const [{ total }] = await db
      .select({ total: count() })
      .from(schema.user)
      .innerJoin(schema.role, eq(schema.user.roleId, schema.role.id))
      .where(
        and(
          eq(schema.role.code, SYSTEM_ROLE_CODES.ADMIN),
          eq(schema.user.status, 'active'),
        ),
      )

    return total
  }

  async function ensureNotLastActiveAdmin(
    existing: UserListItem,
  ): Promise<void> {
    if (
      existing.role?.code === SYSTEM_ROLE_CODES.ADMIN &&
      existing.status === 'active'
    ) {
      const activeAdmins = await countActiveAdmins()
      if (activeAdmins <= 1) {
        throw new UserManagementError(
          '系统至少需要保留一名活跃管理员',
          'FORBIDDEN',
          403,
        )
      }
    }
  }

  async function cleanupReplacedAvatar(
    previousImage: string | null,
    nextImage: string | null,
  ): Promise<void> {
    if (
      !deps.deleteStorageObject ||
      !previousImage ||
      previousImage === nextImage
    ) {
      return
    }
    const previousKey = extractManagedStorageKey(
      previousImage,
      'avatars',
      deps.publicBaseUrl,
    )
    if (!previousKey) {
      return
    }
    const nextKey = extractManagedStorageKey(
      nextImage,
      'avatars',
      deps.publicBaseUrl,
    )
    if (previousKey === nextKey) {
      return
    }
    try {
      await deps.deleteStorageObject(previousKey)
    } catch {
      return
    }
  }

  async function updateUser(input: UpdateUserInput): Promise<UserListItem> {
    const existing = await getUserListItemById(input.id)
    if (!existing) {
      throw new UserManagementError('用户不存在', 'NOT_FOUND', 404)
    }

    let nextName = existing.name
    if (input.name !== undefined) {
      const parsedName = requiredNameSchema.safeParse(input.name)
      if (!parsedName.success) {
        throw new UserManagementError(
          parsedName.error.issues[0]?.message ?? '昵称不能为空',
          'VALIDATION_ERROR',
          400,
        )
      }
      nextName = parsedName.data
    }

    let nextPhone = existing.phone
    if (input.phone !== undefined) {
      nextPhone = validateAndNormalizePhone(input.phone)
      if (nextPhone !== existing.phone) {
        await ensurePhoneAvailable(nextPhone, existing.id)
      }
    }

    let nextRoleId = existing.role?.id ?? null
    if (input.roleId !== undefined) {
      const targetRole = await ensureBuiltInRole(input.roleId)
      if (targetRole.code !== SYSTEM_ROLE_CODES.ADMIN) {
        await ensureNotLastActiveAdmin(existing)
      }
      nextRoleId = targetRole.id
    }

    const nextImage =
      input.image !== undefined
        ? normalizeOptionalString(input.image)
        : existing.image

    await db
      .update(schema.user)
      .set({
        name: nextName,
        phone: nextPhone,
        roleId: nextRoleId,
        image: nextImage,
      })
      .where(eq(schema.user.id, existing.id))

    if (input.image !== undefined) {
      await cleanupReplacedAvatar(existing.image, nextImage)
    }

    const updated = await getUserListItemById(existing.id)
    if (!updated) {
      throw new UserManagementError('用户不存在', 'NOT_FOUND', 404)
    }
    return updated
  }

  async function revokeUserSessions(userId: string): Promise<void> {
    if (deps.auth) {
      const ctx = await deps.auth.$context
      await ctx.internalAdapter.deleteUserSessions(userId)
      return
    }
    await db.delete(schema.session).where(eq(schema.session.userId, userId))
  }

  async function resetUserPassword(
    input: ResetUserPasswordInput,
  ): Promise<void> {
    if (!deps.auth) {
      throw new Error('Auth instance is required to reset passwords')
    }

    const parsedPassword = passwordSchema.safeParse(input.password)
    if (!parsedPassword.success) {
      throw new UserManagementError(
        parsedPassword.error.issues[0]?.message ?? '密码格式不正确',
        'VALIDATION_ERROR',
        400,
      )
    }

    const existing = await getUserListItemById(input.id)
    if (!existing) {
      throw new UserManagementError('用户不存在', 'NOT_FOUND', 404)
    }

    const ctx = await deps.auth.$context
    const passwordHash = await ctx.password.hash(parsedPassword.data)
    if (await ctx.internalAdapter.findCredentialAccount(existing.id)) {
      await ctx.internalAdapter.updatePassword(existing.id, passwordHash)
    } else {
      await ctx.internalAdapter.linkAccount({
        userId: existing.id,
        providerId: 'credential',
        accountId: existing.id,
        password: passwordHash,
      })
    }

    await revokeUserSessions(existing.id)
  }

  async function setUserStatus(
    input: SetUserStatusInput,
  ): Promise<UserListItem> {
    const parsedStatus = userStatusSchema.safeParse(input.status)
    if (!parsedStatus.success) {
      throw new UserManagementError(
        parsedStatus.error.issues[0]?.message ?? '无效的用户状态',
        'VALIDATION_ERROR',
        400,
      )
    }

    const existing = await getUserListItemById(input.id)
    if (!existing) {
      throw new UserManagementError('用户不存在', 'NOT_FOUND', 404)
    }

    if (parsedStatus.data === 'disabled') {
      if (input.actorUserId && input.actorUserId === existing.id) {
        throw new UserManagementError(
          '不能禁用当前登录的本人账号',
          'FORBIDDEN',
          403,
        )
      }
      await ensureNotLastActiveAdmin(existing)
    }

    await db
      .update(schema.user)
      .set({ status: parsedStatus.data })
      .where(eq(schema.user.id, existing.id))

    if (parsedStatus.data === 'disabled') {
      await revokeUserSessions(existing.id)
    }

    const updated = await getUserListItemById(existing.id)
    if (!updated) {
      throw new UserManagementError('用户不存在', 'NOT_FOUND', 404)
    }
    return updated
  }

  async function deleteUser(input: DeleteUserInput): Promise<DeleteUserResult> {
    const existing = await getUserListItemById(input.id)
    if (!existing) {
      throw new UserManagementError('用户不存在', 'NOT_FOUND', 404)
    }

    if (input.actorUserId && input.actorUserId === existing.id) {
      throw new UserManagementError(
        '不能删除当前登录的本人账号',
        'FORBIDDEN',
        403,
      )
    }
    await ensureNotLastActiveAdmin(existing)

    await revokeUserSessions(existing.id)
    await db
      .delete(schema.account)
      .where(eq(schema.account.userId, existing.id))
    await db.delete(schema.user).where(eq(schema.user.id, existing.id))

    await cleanupReplacedAvatar(existing.image, null)

    return { id: existing.id, deleted: true }
  }

  return {
    listUsers,
    listAvailableRoles,
    createUser,
    updateUser,
    resetUserPassword,
    setUserStatus,
    deleteUser,
  }
}

export type UserManagementService = ReturnType<
  typeof createUserManagementService
>
