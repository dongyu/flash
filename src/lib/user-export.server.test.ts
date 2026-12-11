// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { createAuthUser } from '#/lib/auth-users'
import { createRoleService } from '#/lib/role-service'
import { handleUsersExportRequest } from '#/lib/user-export.server'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

async function signInAs(
  auth: ReturnType<typeof createTestAuthContext>['auth'],
  username: string,
  password: string,
): Promise<string> {
  const response = await auth.api.signInUsername({
    body: { username, password },
    asResponse: true,
  })
  return extractCookieHeader(response.headers.get('set-cookie'))
}

describe('handleUsersExportRequest', () => {
  it('returns 401 for unauthenticated requests and 403 for users without user:manage permission', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()

      await createAuthUser({
        auth,
        db,
        username: 'plain_member',
        password: 'Password123!',
        name: 'Plain Member',
        roleId: user.id,
      })

      const unauthResponse = await handleUsersExportRequest(
        new Request('http://localhost/api/users/export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }),
        { db, auth },
      )
      expect(unauthResponse.status).toBe(401)
      expect(await unauthResponse.json()).toEqual({
        error: expect.any(String),
      })

      const memberCookie = await signInAs(auth, 'plain_member', 'Password123!')
      const forbiddenResponse = await handleUsersExportRequest(
        new Request('http://localhost/api/users/export', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: memberCookie,
          },
          body: JSON.stringify({}),
        }),
        { db, auth },
      )
      expect(forbiddenResponse.status).toBe(403)
      expect(await forbiddenResponse.json()).toEqual({
        error: expect.any(String),
      })
    } finally {
      sqlite.close()
    }
  })

  it('returns 400 JSON error for invalid JSON or invalid Zod request body', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin } = await roleService.ensureSystemRoles()

      await createAuthUser({
        auth,
        db,
        username: 'export_admin_bad',
        password: 'Password123!',
        name: 'Export Admin',
        roleId: admin.id,
      })

      const adminCookie = await signInAs(
        auth,
        'export_admin_bad',
        'Password123!',
      )

      const invalidJsonRes = await handleUsersExportRequest(
        new Request('http://localhost/api/users/export', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: '{invalid-json',
        }),
        { db, auth },
      )
      expect(invalidJsonRes.status).toBe(400)
      expect(await invalidJsonRes.json()).toEqual({
        error: expect.any(String),
      })

      const invalidBodyRes = await handleUsersExportRequest(
        new Request('http://localhost/api/users/export', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({ selectedIds: [''] }),
        }),
        { db, auth },
      )
      expect(invalidBodyRes.status).toBe(400)
      expect(await invalidBodyRes.json()).toEqual({
        error: '选中的用户 ID 不能为空',
      })

      const emptySelectedRes = await handleUsersExportRequest(
        new Request('http://localhost/api/users/export', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({ selectedIds: [] }),
        }),
        { db, auth },
      )
      expect(emptySelectedRes.status).toBe(400)
      expect(await emptySelectedRes.json()).toEqual({
        error: '请至少选择一个用户',
      })
    } finally {
      sqlite.close()
    }
  })

  it('streams UTF-8 BOM CSV with whitelist headers, formula protection, filters, and maxRows guard', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, user } = await roleService.ensureSystemRoles()

      const adminUser = await createAuthUser({
        auth,
        db,
        username: 'csv_admin',
        password: 'Password123!',
        name: '=SUM(A1:A2)',
        phone: '13800138001',
        roleId: admin.id,
      })
      const bob = await createAuthUser({
        auth,
        db,
        username: 'csv_bob',
        password: 'Password123!',
        name: 'Bob Member',
        phone: null,
        roleId: user.id,
        status: 'disabled',
      })

      await db
        .update(schema.user)
        .set({ createdAt: new Date('2026-01-01T00:00:00.000Z') })
        .where(eq(schema.user.id, adminUser.id))
      await db
        .update(schema.user)
        .set({ createdAt: new Date('2026-01-02T00:00:00.000Z') })
        .where(eq(schema.user.id, bob.id))

      const adminCookie = await signInAs(auth, 'csv_admin', 'Password123!')

      const allRes = await handleUsersExportRequest(
        new Request('http://localhost/api/users/export', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({}),
        }),
        {
          db,
          auth,
          now: () => new Date('2026-03-04T05:06:07.000Z'),
        },
      )

      expect(allRes.status).toBe(200)
      expect(allRes.headers.get('content-type')).toBe('text/csv; charset=utf-8')
      expect(allRes.headers.get('content-disposition')).toBe(
        'attachment; filename="users-20260304-050607.csv"',
      )
      expect(allRes.headers.get('cache-control')).toBe('no-store')

      const bytes = new Uint8Array(await allRes.arrayBuffer())
      expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])

      const csvText = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
      expect(csvText).toBe(
        '\uFEFF账号,姓名,手机号,角色,状态,创建时间\r\n' +
          'csv_bob,Bob Member,,普通用户,已禁用,2026-01-02T00:00:00.000Z\r\n' +
          "csv_admin,'=SUM(A1:A2),13800138001,管理员,正常,2026-01-01T00:00:00.000Z\r\n",
      )
      expect(csvText).not.toContain('Password123!')

      const filteredRes = await handleUsersExportRequest(
        new Request('http://localhost/api/users/export', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({
            roleId: user.id,
            search: 'csv_bob',
            selectedIds: [bob.id, adminUser.id],
          }),
        }),
        { db, auth },
      )
      expect(filteredRes.status).toBe(200)
      const filteredText = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
        await filteredRes.arrayBuffer(),
      )
      expect(filteredText).toBe(
        '\uFEFF账号,姓名,手机号,角色,状态,创建时间\r\n' +
          'csv_bob,Bob Member,,普通用户,已禁用,2026-01-02T00:00:00.000Z\r\n',
      )

      const limitRes = await handleUsersExportRequest(
        new Request('http://localhost/api/users/export', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({}),
        }),
        { db, auth, maxRows: 1 },
      )
      expect(limitRes.status).toBe(400)
      expect(await limitRes.json()).toEqual({
        error: expect.stringContaining('超过上限'),
      })
    } finally {
      sqlite.close()
    }
  })
})
