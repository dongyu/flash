// @vitest-environment node
import { resolve } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { getSessionFromHeaders } from '#/lib/auth-session.server'
import { createAuth } from '#/lib/auth-shared'

function createTestAuthContext() {
  const sqlite = new Database(':memory:')
  const db = drizzle(sqlite, { schema })
  migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') })
  const auth = createAuth({
    db,
    secret: 'test-secret-with-at-least-32-characters',
    baseURL: 'http://localhost:3000',
  })
  return { sqlite, auth }
}

function extractCookieHeader(setCookie: string | null): string {
  if (!setCookie) return ''
  return setCookie
    .split(/,(?=\s*[^;]+=[^;]+)/)
    .map((part) => part.split(';')[0]?.trim())
    .filter(Boolean)
    .join('; ')
}

describe('getSessionFromHeaders', () => {
  it('returns null when request headers have no session cookie', async () => {
    const { sqlite, auth } = createTestAuthContext()
    try {
      const session = await getSessionFromHeaders(new Headers(), auth)
      expect(session).toBeNull()
    } finally {
      sqlite.close()
    }
  })

  it('returns authenticated session when request headers carry a valid session cookie', async () => {
    const { sqlite, auth } = createTestAuthContext()
    try {
      await auth.api.signUpEmail({
        body: {
          email: 'alice@example.com',
          password: 'Password123!',
          name: 'Alice',
          username: 'alice',
        },
      })

      const signInResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'alice',
            password: 'Password123!',
          }),
        }),
      )

      const cookie = extractCookieHeader(
        signInResponse.headers.get('set-cookie'),
      )
      const session = await getSessionFromHeaders(new Headers({ cookie }), auth)

      expect(session?.user.name).toBe('Alice')
      expect(session?.user.email).toBe('alice@example.com')
    } finally {
      sqlite.close()
    }
  })
})
