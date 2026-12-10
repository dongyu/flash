// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { toServerSession } from '#/lib/auth-session'
import { getSessionFromHeaders } from '#/lib/auth-session.server'
import { createAuthUser } from '#/lib/auth-users'
import { ALL_PERMISSIONS, PERMISSIONS } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

describe('getSessionFromHeaders and toServerSession', () => {
  it('returns null when request headers have no session cookie', async () => {
    const { sqlite, auth } = createTestAuthContext()
    try {
      const session = await getSessionFromHeaders(new Headers(), auth)
      expect(session).toBeNull()
      expect(toServerSession(session)).toBeNull()
    } finally {
      sqlite.close()
    }
  })

  it('exposes username, phone, status, role, and permissions in server session', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin } = await roleService.ensureSystemRoles()

      await createAuthUser({
        auth,
        db,
        username: 'alice',
        password: 'Password123!',
        name: 'Alice',
        email: 'alice@example.com',
        phone: '13900139000',
        roleId: admin.id,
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

      expect(toServerSession(session)).toEqual({
        user: {
          id: session!.user.id,
          name: 'Alice',
          email: 'alice@example.com',
          image: null,
          username: 'alice',
          phone: '13900139000',
          status: 'active',
          role: {
            id: admin.id,
            code: 'admin',
            name: '管理员',
          },
          permissions: ALL_PERMISSIONS,
        },
      })
    } finally {
      sqlite.close()
    }
  })

  it('exposes user image and regular user permissions when phone is null', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()

      await createAuthUser({
        auth,
        db,
        username: 'bob',
        password: 'Password123!',
        name: 'Bob',
        email: 'bob@example.com',
        image: 'https://example.com/bob.png',
        roleId: user.id,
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

      const cookie = extractCookieHeader(
        signInResponse.headers.get('set-cookie'),
      )
      const session = await getSessionFromHeaders(new Headers({ cookie }), auth)

      expect(toServerSession(session)).toEqual({
        user: {
          id: session!.user.id,
          name: 'Bob',
          email: 'bob@example.com',
          image: 'https://example.com/bob.png',
          username: 'bob',
          phone: null,
          status: 'active',
          role: {
            id: user.id,
            code: 'user',
            name: '普通用户',
          },
          permissions: [PERMISSIONS.ACCOUNT_MANAGE],
        },
      })
    } finally {
      sqlite.close()
    }
  })

  it('returns null from getSessionFromHeaders and toServerSession when user is disabled', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()

      const created = await createAuthUser({
        auth,
        db,
        username: 'charlie',
        password: 'Password123!',
        roleId: user.id,
      })

      const signInResponse = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'charlie',
            password: 'Password123!',
          }),
        }),
      )
      const cookie = extractCookieHeader(
        signInResponse.headers.get('set-cookie'),
      )

      await db
        .update(schema.user)
        .set({ status: 'disabled' })
        .where(eq(schema.user.id, created.id))

      const session = await getSessionFromHeaders(new Headers({ cookie }), auth)
      expect(session).toBeNull()
      expect(
        toServerSession({
          user: {
            id: created.id,
            name: 'charlie',
            email: 'charlie@flash.local',
            status: 'disabled',
          },
        }),
      ).toBeNull()
    } finally {
      sqlite.close()
    }
  })
})
