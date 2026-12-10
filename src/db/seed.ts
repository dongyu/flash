import { spawnSync } from 'node:child_process'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadDotenv } from 'dotenv'
import { eq, or } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { drizzle as drizzleD1 } from 'drizzle-orm/d1'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from './schema.ts'
import { createAuth } from '../lib/auth-shared.ts'
import type { AuthInstance } from '../lib/auth-shared.ts'
import { createAuthUser } from '../lib/auth-users.ts'
import { createRoleService } from '../lib/role-service.ts'

const LOCAL_D1_FALLBACK_ID = '00000000-0000-4000-8000-000000000001'

export const DEFAULT_SEED_USER = {
  username: 'demo',
  name: 'Demo User',
  email: 'demo@flash.local',
  password: 'Password123!',
} as const

export const DEFAULT_SEED_REGULAR_USER = {
  username: 'user',
  name: 'Regular User',
  email: 'user@flash.local',
  password: 'Password123!',
} as const

export type SeedTarget = 'sqlite' | 'd1-local' | 'd1-remote'

export type SeedDatabase =
  BetterSQLite3Database<typeof schema> | DrizzleD1Database<typeof schema>

type QueryableSeedDatabase = BaseSQLiteDatabase<'sync', unknown, typeof schema>

export interface SeedDevUserOptions {
  db: SeedDatabase
  auth: AuthInstance
}

export interface SeedAccountResult {
  created: boolean
  username: string
  email: string
  password: string
}

export interface SeedDevUserResult extends SeedAccountResult {
  regularUser: SeedAccountResult
}

export interface ResolveSeedTargetOptions {
  argv?: string[]
  env?: Record<string, string | undefined>
}

export interface SeedDatabaseContext {
  target: SeedTarget
  db: SeedDatabase
  dispose: () => Promise<void>
}

export function resolveSeedTarget({
  argv = process.argv.slice(2),
  env = process.env,
}: ResolveSeedTargetOptions = {}): SeedTarget {
  const hasSqliteFlag = argv.includes('--sqlite')
  const hasD1Flag = argv.includes('--d1')
  const hasLocalFlag = argv.includes('--local')
  const hasRemoteFlag = argv.includes('--remote')

  if (hasSqliteFlag && (hasD1Flag || hasLocalFlag || hasRemoteFlag)) {
    throw new Error('Cannot combine --sqlite with --d1, --local, or --remote.')
  }
  if (hasLocalFlag && hasRemoteFlag) {
    throw new Error('Cannot combine --local with --remote.')
  }
  if (hasSqliteFlag) {
    return 'sqlite'
  }
  if (hasRemoteFlag) {
    return 'd1-remote'
  }
  if (hasD1Flag || hasLocalFlag) {
    return 'd1-local'
  }

  const explicitTarget = env.SEED_DB_TARGET?.trim()
  if (explicitTarget) {
    if (explicitTarget === 'sqlite') return 'sqlite'
    if (explicitTarget === 'd1' || explicitTarget === 'd1-local') {
      return 'd1-local'
    }
    if (explicitTarget === 'd1-remote') return 'd1-remote'
    throw new Error(
      `Unsupported SEED_DB_TARGET "${explicitTarget}". Expected "sqlite", "d1-local", or "d1-remote".`,
    )
  }

  return env.NITRO_PRESET?.trim() ? 'sqlite' : 'd1-local'
}

function runCfCli(args: string[], capture = false) {
  const cfBin = resolve(process.cwd(), 'node_modules/.bin/cf')
  return spawnSync(cfBin, args, {
    stdio: capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
  })
}

function resolveRemoteD1DatabaseId(dbName: string): string {
  const result = runCfCli(['d1', 'list', '--name', dbName], true)
  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || `无法获取远程 D1 数据库 "${dbName}" 的 ID。`,
    )
  }

  const parsed: unknown = JSON.parse(result.stdout)
  const matched = Array.isArray(parsed)
    ? parsed.find(
        (item): item is { name?: string; uuid?: string } =>
          typeof item === 'object' &&
          item !== null &&
          (item as { name?: string }).name === dbName,
      )
    : undefined

  if (matched?.uuid) {
    return matched.uuid
  }

  throw new Error(
    `未找到名为 "${dbName}" 的远程 D1 数据库。请先运行 pnpm db:d1:create，或在环境变量中设置 CLOUDFLARE_D1_DATABASE_ID。`,
  )
}

function resolveD1DatabaseConfig(isRemote: boolean) {
  const databaseName = process.env.CLOUDFLARE_D1_DATABASE_NAME || 'flash-db'
  if (process.env.CLOUDFLARE_D1_DATABASE_ID) {
    return {
      databaseName,
      databaseId: process.env.CLOUDFLARE_D1_DATABASE_ID,
    }
  }
  if (!isRemote) {
    return {
      databaseName,
      databaseId: LOCAL_D1_FALLBACK_ID,
    }
  }
  return {
    databaseName,
    databaseId: resolveRemoteD1DatabaseId(databaseName),
  }
}

function applyLocalD1Migrations(databaseId: string) {
  const migrationsDir = resolve(process.cwd(), 'drizzle')
  if (!existsSync(migrationsDir)) {
    throw new Error('未找到 ./drizzle 迁移目录，请先运行 pnpm db:generate。')
  }

  const result = runCfCli([
    'd1',
    'migrations',
    'apply',
    databaseId,
    '--local',
    '--dir',
    './drizzle',
  ])
  if (result.status !== 0) {
    throw new Error(`本地 D1 迁移执行失败（exit ${result.status ?? 1}）。`)
  }
}

export async function resolveSeedDatabase(
  target: SeedTarget,
): Promise<SeedDatabaseContext> {
  if (target === 'sqlite') {
    const { db } = await import('./index.node.ts')
    migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') })
    return {
      target,
      db,
      dispose: async () => {
        db.$client.close()
      },
    }
  }

  const isRemote = target === 'd1-remote'
  const { databaseName, databaseId } = resolveD1DatabaseConfig(isRemote)
  if (!isRemote) {
    applyLocalD1Migrations(databaseId)
  }

  const configPath = resolve(
    tmpdir(),
    `flash-seed-wrangler-${process.pid}-${Date.now()}.json`,
  )
  writeFileSync(
    configPath,
    JSON.stringify({
      name: 'flash',
      compatibility_date: '2026-12-09',
      d1_databases: [
        {
          binding: 'DB',
          database_name: databaseName,
          database_id: databaseId,
          ...(isRemote ? { remote: true } : {}),
        },
      ],
    }),
  )

  try {
    const { getPlatformProxy } = await import('wrangler')
    const proxy = await getPlatformProxy<{
      DB: Parameters<typeof drizzleD1>[0]
    }>({
      configPath,
      persist: { path: resolve(process.cwd(), '.cloudflare/state/v3') },
      remoteBindings: isRemote,
    })

    const db = drizzleD1(proxy.env.DB, { schema })
    return {
      target,
      db,
      dispose: async () => {
        await proxy.dispose()
        rmSync(configPath, { force: true })
      },
    }
  } catch (error) {
    rmSync(configPath, { force: true })
    throw error
  }
}

interface SeedAccountSpec {
  username: string
  name: string
  email: string
  password: string
}

async function ensureSeedAccount({
  db,
  auth,
  account,
  roleId,
  enforceRole,
}: {
  db: SeedDatabase
  auth: AuthInstance
  account: SeedAccountSpec
  roleId: string
  enforceRole: boolean
}): Promise<SeedAccountResult> {
  const queryDb = db as unknown as QueryableSeedDatabase
  const username = account.username.trim()
  const normalizedUsername = username.toLowerCase()
  const email = account.email.trim().toLowerCase()
  const name = account.name.trim()
  const password = account.password

  const existingRows = await queryDb
    .select({
      id: schema.user.id,
      roleId: schema.user.roleId,
      status: schema.user.status,
    })
    .from(schema.user)
    .where(
      or(
        eq(schema.user.username, normalizedUsername),
        eq(schema.user.email, email),
      ),
    )
    .limit(1)

  if (existingRows.length > 0) {
    const existing = existingRows[0]
    const shouldUpdateRole = enforceRole
      ? existing.roleId !== roleId
      : !existing.roleId
    const shouldUpdateStatus = enforceRole && existing.status !== 'active'
    if (shouldUpdateRole || shouldUpdateStatus) {
      await queryDb
        .update(schema.user)
        .set({
          ...(shouldUpdateRole ? { roleId } : {}),
          ...(shouldUpdateStatus ? { status: 'active' } : {}),
        })
        .where(eq(schema.user.id, existing.id))
    }

    return {
      created: false,
      username: normalizedUsername,
      email,
      password,
    }
  }

  await createAuthUser({
    auth,
    db,
    username,
    password,
    name,
    email,
    roleId,
    status: 'active',
  })

  return {
    created: true,
    username: normalizedUsername,
    email,
    password,
  }
}

export async function seedDevUser({
  db,
  auth,
}: SeedDevUserOptions): Promise<SeedDevUserResult> {
  const roleService = createRoleService(db)
  const { admin, user } = await roleService.ensureSystemRoles()

  const adminResult = await ensureSeedAccount({
    db,
    auth,
    account: DEFAULT_SEED_USER,
    roleId: admin.id,
    enforceRole: true,
  })

  const regularResult = await ensureSeedAccount({
    db,
    auth,
    account: DEFAULT_SEED_REGULAR_USER,
    roleId: user.id,
    enforceRole: false,
  })

  return {
    ...adminResult,
    regularUser: regularResult,
  }
}

async function runSeedCli() {
  loadDotenv({ path: ['.env.local', '.env'], quiet: true })

  const target = resolveSeedTarget()
  const { db, dispose } = await resolveSeedDatabase(target)

  try {
    const auth = createAuth({
      db,
      secret: process.env.BETTER_AUTH_SECRET,
      baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
    })

    const result = await seedDevUser({ db, auth })
    const adminLabel = result.created ? 'Created' : 'Already exists'
    const regularLabel = result.regularUser.created
      ? 'Created'
      : 'Already exists'
    console.log(
      `[db:seed] (${target}) [admin] ${adminLabel}: username="${result.username}", password="${result.password}", email="${result.email}"`,
    )
    console.log(
      `[db:seed] (${target}) [user] ${regularLabel}: username="${result.regularUser.username}", password="${result.regularUser.password}", email="${result.regularUser.email}"`,
    )
  } finally {
    await dispose()
  }
}

const isMain =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  runSeedCli().catch((error: unknown) => {
    console.error('[db:seed] Failed:', error)
    process.exit(1)
  })
}
