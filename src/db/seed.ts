import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadDotenv } from 'dotenv'
import { eq, or } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

import * as schema from './schema.ts'
import { createAuth } from '../lib/auth-shared.ts'
import type { AuthInstance } from '../lib/auth-shared.ts'

export const DEFAULT_SEED_USER = {
  username: 'demo',
  name: 'Demo User',
  email: 'demo@flash.local',
  password: 'Password123!',
} as const

export interface SeedUserInput {
  username?: string
  name?: string
  email?: string
  password?: string
}

export interface SeedDevUserOptions {
  db: BetterSQLite3Database<typeof schema>
  auth: AuthInstance
  user?: SeedUserInput
}

export interface SeedDevUserResult {
  created: boolean
  username: string
  email: string
  password: string
}

export async function seedDevUser({
  db,
  auth,
  user: input,
}: SeedDevUserOptions): Promise<SeedDevUserResult> {
  const username = (input?.username ?? DEFAULT_SEED_USER.username).trim()
  const normalizedUsername = username.toLowerCase()
  const email = (input?.email ?? DEFAULT_SEED_USER.email).trim().toLowerCase()
  const name = (input?.name ?? DEFAULT_SEED_USER.name).trim()
  const password = input?.password ?? DEFAULT_SEED_USER.password

  const existing = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(
      or(
        eq(schema.user.username, normalizedUsername),
        eq(schema.user.email, email),
      ),
    )
    .limit(1)

  if (existing.length > 0) {
    return {
      created: false,
      username: normalizedUsername,
      email,
      password,
    }
  }

  await auth.api.signUpEmail({
    body: {
      email,
      password,
      name,
      username,
    },
  })

  return {
    created: true,
    username: normalizedUsername,
    email,
    password,
  }
}

async function runSeedCli() {
  loadDotenv({ path: ['.env.local', '.env'], quiet: true })

  const { db } = await import('./index.node.ts')
  migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') })

  const auth = createAuth({
    db,
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
  })

  const result = await seedDevUser({ db, auth })
  const statusLabel = result.created ? 'Created' : 'Already exists'
  console.log(
    `[db:seed] ${statusLabel}: username="${result.username}", password="${result.password}", email="${result.email}"`,
  )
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
