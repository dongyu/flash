import { resolve } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'

import * as schema from '#/db/schema'
import { createAuth } from '#/lib/auth-shared'

export function createTestAuthContext() {
  const sqlite = new Database(':memory:')
  const db = drizzle(sqlite, { schema })
  migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') })
  const auth = createAuth({
    db,
    secret: 'test-secret-with-at-least-32-characters',
    baseURL: 'http://localhost:3000',
  })
  return { sqlite, db, auth }
}

export function extractCookieHeader(setCookie: string | null): string {
  if (!setCookie) return ''
  return setCookie
    .split(/,(?=\s*[^;]+=[^;]+)/)
    .map((part) => part.split(';')[0]?.trim())
    .filter(Boolean)
    .join('; ')
}
