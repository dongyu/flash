// @vitest-environment node
import { resolve } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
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
  return { sqlite, db, auth }
}

function extractCookieHeader(setCookie: string | null): string {
  if (!setCookie) return ''
  return setCookie
    .split(/,(?=\s*[^;]+=[^;]+)/)
    .map((part) => part.split(';')[0]?.trim())
    .filter(Boolean)
    .join('; ')
}

describe('auth username sign-in', () => {
  it('signs in case-insensitively with username and issues a valid session cookie', async () => {
    const { sqlite, auth } = createTestAuthContext()
    try {
      await auth.api.signUpEmail({
        body: {
          email: 'alice@example.com',
          password: 'Password123!',
          name: 'Alice',
          username: 'Alice',
        },
      })

      const signInResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'ALICE',
            password: 'Password123!',
          }),
        }),
      )

      expect(signInResponse.status).toBe(200)
      const cookie = extractCookieHeader(
        signInResponse.headers.get('set-cookie'),
      )
      expect(cookie).toContain('better-auth.session_token=')

      const sessionResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/get-session', {
          method: 'GET',
          headers: { cookie },
        }),
      )
      expect(sessionResponse.status).toBe(200)
      const sessionBody = await sessionResponse.json<{
        user?: { username?: string; displayUsername?: string }
      }>()
      expect(sessionBody.user?.username).toBe('alice')
      expect(sessionBody.user?.displayUsername).toBe('Alice')
    } finally {
      sqlite.close()
    }
  })

  it('rejects invalid password and unknown username without issuing a session cookie', async () => {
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

      const wrongPasswordResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'alice',
            password: 'WrongPassword!',
          }),
        }),
      )
      expect(wrongPasswordResponse.status).toBe(401)
      expect(wrongPasswordResponse.headers.get('set-cookie')).toBeNull()

      const unknownUserResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'nonexistent',
            password: 'Password123!',
          }),
        }),
      )
      expect(unknownUserResponse.status).toBe(401)
      expect(unknownUserResponse.headers.get('set-cookie')).toBeNull()
    } finally {
      sqlite.close()
    }
  })
})
