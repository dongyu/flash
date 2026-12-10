import { and, eq, ne } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '../db/schema.ts'
import type { UserStatus } from '../db/schema.ts'
import type { AuthInstance } from './auth-shared.ts'
import type { AppDatabase } from './role-service.ts'
import { extractManagedStorageKey } from './storage-shared.ts'
import {
  changePasswordFormSchema,
  normalizeOptionalString,
  optionalPhoneSchema,
  requiredNameSchema,
} from './user-validation.ts'

type QueryableDb = BaseSQLiteDatabase<'async', unknown, typeof schema>

const ALLOWED_PROFILE_KEYS = new Set(['name', 'phone', 'image'])
const ALLOWED_PASSWORD_KEYS = new Set([
  'currentPassword',
  'newPassword',
  'confirmPassword',
])

export interface AccountRoleSummary {
  id: string
  code: string
  name: string
}

export interface AccountProfile {
  id: string
  username: string | null
  name: string
  email: string
  phone: string | null
  image: string | null
  status: UserStatus
  role: AccountRoleSummary | null
}

export interface UpdateMyProfileInput {
  name?: string
  phone?: string | null
  image?: string | null
}

export interface ChangeMyPasswordInput {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export type AccountSettingsErrorCode =
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_PASSWORD'

export class AccountSettingsError extends Error {
  readonly code: AccountSettingsErrorCode
  readonly status: 400 | 403 | 404 | 409

  constructor(
    message: string,
    code: AccountSettingsErrorCode,
    status: 400 | 403 | 404 | 409,
  ) {
    super(message)
    this.name = 'AccountSettingsError'
    this.code = code
    this.status = status
  }
}

export interface AccountSettingsServiceDeps {
  auth?: AuthInstance
  deleteStorageObject?: (key: string) => Promise<void>
  publicBaseUrl?: string
}

const accountSelectFields = {
  id: schema.user.id,
  username: schema.user.username,
  name: schema.user.name,
  email: schema.user.email,
  phone: schema.user.phone,
  image: schema.user.image,
  status: schema.user.status,
  roleId: schema.role.id,
  roleCode: schema.role.code,
  roleName: schema.role.name,
}

function validateAndNormalizePhone(
  rawPhone: string | null | undefined,
): string | null {
  const normalized = normalizeOptionalString(rawPhone)
  const parsed = optionalPhoneSchema.safeParse(normalized)
  if (!parsed.success) {
    throw new AccountSettingsError(
      parsed.error.issues[0]?.message ?? '请输入有效的中国大陆手机号',
      'VALIDATION_ERROR',
      400,
    )
  }
  return normalized
}

function assertNoDisallowedFields(
  input: object,
  allowedKeys: ReadonlySet<string>,
): void {
  const keys = Object.keys(input)
  const disallowed = keys.filter((key) => !allowedKeys.has(key))
  if (disallowed.length > 0) {
    throw new AccountSettingsError(
      '不允许通过个人账户接口修改受限字段',
      'FORBIDDEN',
      403,
    )
  }
}

export function createAccountSettingsService(
  database: AppDatabase,
  deps: AccountSettingsServiceDeps = {},
) {
  const db = database as unknown as QueryableDb

  async function getAccountProfileById(
    userId: string,
  ): Promise<AccountProfile | null> {
    const rows = await db
      .select(accountSelectFields)
      .from(schema.user)
      .leftJoin(schema.role, eq(schema.user.roleId, schema.role.id))
      .where(eq(schema.user.id, userId))
      .limit(1)

    if (rows.length === 0) {
      return null
    }

    const row = rows[0]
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
    }
  }

  async function ensurePhoneAvailable(
    phone: string | null,
    currentUserId: string,
  ): Promise<void> {
    if (!phone) {
      return
    }
    const existing = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(
        and(eq(schema.user.phone, phone), ne(schema.user.id, currentUserId)),
      )
      .limit(1)

    if (existing.length > 0) {
      throw new AccountSettingsError(
        '该手机号已被其他用户使用',
        'CONFLICT',
        409,
      )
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

  async function updateMyProfile(
    userId: string,
    input: UpdateMyProfileInput,
  ): Promise<AccountProfile> {
    assertNoDisallowedFields(input, ALLOWED_PROFILE_KEYS)

    const existing = await getAccountProfileById(userId)
    if (!existing) {
      throw new AccountSettingsError('用户不存在', 'NOT_FOUND', 404)
    }

    let nextName = existing.name
    if (input.name !== undefined) {
      const parsedName = requiredNameSchema.safeParse(input.name)
      if (!parsedName.success) {
        throw new AccountSettingsError(
          parsedName.error.issues[0]?.message ?? '请输入昵称',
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

    const nextImage =
      input.image !== undefined
        ? normalizeOptionalString(input.image)
        : existing.image

    await db
      .update(schema.user)
      .set({
        name: nextName,
        phone: nextPhone,
        image: nextImage,
      })
      .where(eq(schema.user.id, existing.id))

    if (input.image !== undefined) {
      await cleanupReplacedAvatar(existing.image, nextImage)
    }

    const updated = await getAccountProfileById(existing.id)
    if (!updated) {
      throw new AccountSettingsError('用户不存在', 'NOT_FOUND', 404)
    }
    return updated
  }

  async function changeMyPassword(
    userId: string,
    input: ChangeMyPasswordInput,
  ): Promise<{ status: true }> {
    assertNoDisallowedFields(input, ALLOWED_PASSWORD_KEYS)

    const parsed = changePasswordFormSchema.safeParse(input)
    if (!parsed.success) {
      throw new AccountSettingsError(
        parsed.error.issues[0]?.message ?? '密码格式不正确',
        'VALIDATION_ERROR',
        400,
      )
    }

    if (!deps.auth) {
      throw new Error('Auth instance is required to change password')
    }

    const ctx = await deps.auth.$context
    const account = await ctx.internalAdapter.findCredentialAccount(userId)
    if (!account || !account.password) {
      throw new AccountSettingsError(
        '当前账号未配置密码登录方式',
        'VALIDATION_ERROR',
        400,
      )
    }

    const isCurrentPasswordValid = await ctx.password.verify({
      hash: account.password,
      password: parsed.data.currentPassword,
    })
    if (!isCurrentPasswordValid) {
      throw new AccountSettingsError('原密码错误', 'INVALID_PASSWORD', 400)
    }

    const nextHash = await ctx.password.hash(parsed.data.newPassword)
    await ctx.internalAdapter.updatePassword(userId, nextHash)

    return { status: true }
  }

  return {
    updateMyProfile,
    changeMyPassword,
  }
}

export type AccountSettingsService = ReturnType<
  typeof createAccountSettingsService
>
