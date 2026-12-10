// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { getSessionFromHeaders } from '#/lib/auth-session.server'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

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
