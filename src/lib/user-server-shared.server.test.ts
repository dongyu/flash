// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { createAuthUser } from '#/lib/auth-users'
import { AuthorizationError, PERMISSIONS } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import {
  requireAuthorizedSession,
  resolveUserServerDeps,
} from '#/lib/user-server-shared.server'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

describe('user-server-shared.server', () => {
  it('resolves explicit server dependency overrides and falls back to defaults', () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const deleteStorageObject = vi.fn().mockResolvedValue(undefined)
      const resolved = resolveUserServerDeps({
        db,
        auth,
        deleteStorageObject,
        publicBaseUrl: 'https://cdn.example.com',
      })

      expect(resolved.db).toBe(db)
      expect(resolved.serviceDeps).toEqual({
        auth,
        deleteStorageObject,
        publicBaseUrl: 'https://cdn.example.com',
      })

      const defaults = resolveUserServerDeps()
      expect(defaults.db).toBeDefined()
      expect(defaults.serviceDeps.auth).toBeDefined()
      expect(typeof defaults.serviceDeps.deleteStorageObject).toBe('function')
    } finally {
      sqlite.close()
    }
  })

  it('requires an authenticated session with the requested permission', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()
      const alice = await createAuthUser({
        auth,
        db,
        username: 'alice',
        password: 'Password123!',
        roleId: user.id,
      })

      await expect(
        requireAuthorizedSession(
          new Headers(),
          PERMISSIONS.ACCOUNT_MANAGE,
          auth,
        ),
      ).rejects.toBeInstanceOf(AuthorizationError)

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
      const headers = new Headers({
        cookie: extractCookieHeader(signInResponse.headers.get('set-cookie')),
      })

      await expect(
        requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, auth),
      ).rejects.toBeInstanceOf(AuthorizationError)

      const session = await requireAuthorizedSession(
        headers,
        PERMISSIONS.ACCOUNT_MANAGE,
        auth,
      )
      expect(session.user.id).toBe(alice.id)
    } finally {
      sqlite.close()
    }
  })
})
