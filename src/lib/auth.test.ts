// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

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
