import { eq } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '../db/schema.ts'
import type { UserStatus } from '../db/schema.ts'
import type { AuthInstance } from './auth-shared.ts'
import type { AppDatabase } from './role-service.ts'
import { createRoleService } from './role-service.ts'

export interface CreateAuthUserOptions {
  auth: AuthInstance
  db: AppDatabase
  username: string
  password: string
  name?: string | null
  email?: string | null
  image?: string | null
  phone?: string | null
  roleId?: string | null
  roleCode?: string
  status?: UserStatus
  emailVerified?: boolean
}

export function buildPlaceholderEmail(normalizedUsername: string): string {
  return `${normalizedUsername}@flash.local`
}

export async function createAuthUser({
  auth,
  db,
  username,
  password,
  name,
  email,
  image,
  phone,
  roleId,
  roleCode,
  status = 'active',
  emailVerified = false,
}: CreateAuthUserOptions) {
  const trimmedUsername = username.trim()
  if (!trimmedUsername) {
    throw new Error('用户名不能为空')
  }
  const normalizedUsername = trimmedUsername.toLowerCase()
  const resolvedEmail = email?.trim()
    ? email.trim().toLowerCase()
    : buildPlaceholderEmail(normalizedUsername)
  const resolvedName = name?.trim() || trimmedUsername
  const resolvedPhone = phone?.trim() ? phone.trim() : null

  const roleService = createRoleService(db)
  let resolvedRoleId = roleId ?? null
  if (!resolvedRoleId && roleCode) {
    const targetRole = await roleService.getRoleByCode(roleCode)
    if (!targetRole) {
      throw new Error(`角色编码 "${roleCode}" 不存在`)
    }
    resolvedRoleId = targetRole.id
  }
  if (!resolvedRoleId) {
    const defaultRole = await roleService.getRoleByCode('user')
    resolvedRoleId = defaultRole?.id ?? null
  }

  const ctx = await auth.$context
  const passwordHash = await ctx.password.hash(password)

  const createdUser = await ctx.internalAdapter.createUser(
    {
      email: resolvedEmail,
      name: resolvedName,
      username: normalizedUsername,
      displayUsername: trimmedUsername,
      image: image ?? null,
      phone: resolvedPhone,
      roleId: resolvedRoleId,
      status,
      emailVerified,
    },
    { method: 'admin' },
  )

  try {
    await ctx.internalAdapter.linkAccount({
      userId: createdUser.id,
      providerId: 'credential',
      accountId: createdUser.id,
      password: passwordHash,
    })
  } catch (error) {
    await (db as unknown as BaseSQLiteDatabase<'async', unknown, typeof schema>)
      .delete(schema.user)
      .where(eq(schema.user.id, createdUser.id))
    throw error
  }

  return createdUser
}
