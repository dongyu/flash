import { and, eq, ne } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '../db/schema.ts'
import type { AuthInstance } from './auth-shared.ts'
import { extractManagedStorageKey } from './storage-shared.ts'
import {
  normalizeOptionalString,
  optionalPhoneSchema,
} from './user-validation.ts'

export type QueryableUserDb = BaseSQLiteDatabase<
  'async',
  unknown,
  typeof schema
>

export interface UserServiceDeps {
  auth?: AuthInstance
  deleteStorageObject?: (key: string) => Promise<void>
  publicBaseUrl?: string
}

export function validateAndNormalizePhone(
  rawPhone: string | null | undefined,
  createError: (message: string) => Error,
): string | null {
  const normalized = normalizeOptionalString(rawPhone)
  const parsed = optionalPhoneSchema.safeParse(normalized)
  if (!parsed.success) {
    throw createError(
      parsed.error.issues[0]?.message ?? '请输入有效的中国大陆手机号',
    )
  }
  return normalized
}

export async function ensurePhoneAvailable(
  db: QueryableUserDb,
  phone: string | null,
  excludeUserId: string | undefined,
  createError: (message: string) => Error,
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
    throw createError('该手机号已被其他用户使用')
  }
}

export async function cleanupReplacedAvatar(
  deps: Pick<UserServiceDeps, 'deleteStorageObject' | 'publicBaseUrl'>,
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
