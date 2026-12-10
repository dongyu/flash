// @vitest-environment node
import { count, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { createAuthUser } from '#/lib/auth-users'
import { ALL_PERMISSIONS, PERMISSIONS } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

describe('auth username sign-in, disabled users, and sign-up guard', () => {
  it('blocks public sign-up via both HTTP endpoint and server signUpEmail API', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const signUpResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-up/email', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'intruder@flash.local',
            password: 'Password123!',
            name: 'Intruder',
            username: 'intruder',
          }),
        }),
      )

      expect(signUpResponse.status).toBe(400)
      const [{ total }] = await db.select({ total: count() }).from(schema.user)
      expect(total).toBe(0)

      await expect(
        auth.api.signUpEmail({
          body: {
            email: 'intruder@flash.local',
            password: 'Password123!',
            name: 'Intruder',
            username: 'intruder',
          },
        }),
      ).rejects.toThrow()
    } finally {
      sqlite.close()
    }
  })

  it('signs in case-insensitively with username and exposes role and permissions in session', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin } = await roleService.ensureSystemRoles()

      await createAuthUser({
        auth,
        db,
        username: 'Alice',
        password: 'Password123!',
        name: 'Alice',
        email: 'alice@example.com',
        phone: '13800138000',
        roleId: admin.id,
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
        user?: {
          username?: string
          displayUsername?: string
          phone?: string | null
          status?: string
          role?: { id: string; code: string; name: string } | null
          permissions?: Array<string>
        }
      }>()
      expect(sessionBody.user?.username).toBe('alice')
      expect(sessionBody.user?.displayUsername).toBe('Alice')
      expect(sessionBody.user?.phone).toBe('13800138000')
      expect(sessionBody.user?.status).toBe('active')
      expect(sessionBody.user?.role).toEqual({
        id: admin.id,
        code: 'admin',
        name: '管理员',
      })
      expect(sessionBody.user?.permissions).toEqual(ALL_PERMISSIONS)
    } finally {
      sqlite.close()
    }
  })

  it('rejects invalid password and unknown username without issuing a session cookie', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()

      await createAuthUser({
        auth,
        db,
        username: 'alice',
        password: 'Password123!',
        name: 'Alice',
        roleId: user.id,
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

  it('blocks disabled users from signing in and immediately invalidates existing sessions', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user: userRole } = await roleService.ensureSystemRoles()

      const created = await createAuthUser({
        auth,
        db,
        username: 'bob',
        password: 'Password123!',
        roleId: userRole.id,
      })

      const signInResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'bob',
            password: 'Password123!',
          }),
        }),
      )
      expect(signInResponse.status).toBe(200)
      const cookie = extractCookieHeader(
        signInResponse.headers.get('set-cookie'),
      )

      const activeSession = await auth.api.getSession({
        headers: new Headers({ cookie }),
      })
      expect(activeSession?.user.permissions).toEqual([
        PERMISSIONS.ACCOUNT_MANAGE,
      ])

      await db
        .update(schema.user)
        .set({ status: 'disabled' })
        .where(eq(schema.user.id, created.id))

      const getSessionAfterDisable = await auth.handler(
        new Request('http://localhost:3000/api/auth/get-session', {
          method: 'GET',
          headers: { cookie },
        }),
      )
      expect(getSessionAfterDisable.status).toBe(200)
      expect(await getSessionAfterDisable.json()).toBeNull()

      const [{ sessionCount }] = await db
        .select({ sessionCount: count() })
        .from(schema.session)
        .where(eq(schema.session.userId, created.id))
      expect(sessionCount).toBe(0)

      const disabledSignInResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'bob',
            password: 'Password123!',
          }),
        }),
      )
      expect(disabledSignInResponse.status).toBe(403)
      expect(disabledSignInResponse.headers.get('set-cookie')).toBeNull()
    } finally {
      sqlite.close()
    }
  })
})
