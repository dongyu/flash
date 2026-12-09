// @vitest-environment node
import { resolve } from 'node:path'
import Database from 'better-sqlite3'
import { count } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { DEFAULT_SEED_USER, seedDevUser } from '#/db/seed'
import { createAuth } from '#/lib/auth-shared'

describe('seedDevUser', () => {
  it('creates a sign-in ready user idempotently across repeated runs', async () => {
    const sqlite = new Database(':memory:')
    try {
      const db = drizzle(sqlite, { schema })
      migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') })
      const auth = createAuth({
        db,
        secret: 'test-secret-with-at-least-32-characters',
        baseURL: 'http://localhost:3000',
      })

      const first = await seedDevUser({ db, auth })
      expect(first.created).toBe(true)
      expect(first.username).toBe(DEFAULT_SEED_USER.username.toLowerCase())

      const second = await seedDevUser({ db, auth })
      expect(second.created).toBe(false)
      expect(second.username).toBe(DEFAULT_SEED_USER.username.toLowerCase())

      const [{ total }] = await db.select({ total: count() }).from(schema.user)
      expect(total).toBe(1)

      const signInResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: DEFAULT_SEED_USER.username.toUpperCase(),
            password: DEFAULT_SEED_USER.password,
          }),
        }),
      )
      expect(signInResponse.status).toBe(200)
      expect(signInResponse.headers.get('set-cookie')).toContain(
        'better-auth.session_token=',
      )
    } finally {
      sqlite.close()
    }
  })
})
