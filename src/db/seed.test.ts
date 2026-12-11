// @vitest-environment node
import Database from 'better-sqlite3'
import { count, eq } from 'drizzle-orm'
import { drizzle as drizzleD1 } from 'drizzle-orm/d1'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { drizzle as drizzleSqlite } from 'drizzle-orm/better-sqlite3'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import {
  DEFAULT_SEED_REGULAR_USER,
  DEFAULT_SEED_USER,
  resolveSeedTarget,
  seedDevUser,
} from '#/db/seed'
import { createAuth } from '#/lib/auth-shared'
import { ALL_PERMISSIONS, PERMISSIONS } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

function createInMemoryD1Client(sqlite: Database.Database) {
  function bindStatement(sqlText: string, params: unknown[] = []) {
    const stmt = sqlite.prepare(sqlText)
    return {
      bind(...boundParams: unknown[]) {
        return bindStatement(sqlText, boundParams)
      },
      async all() {
        const results = stmt.all(...params)
        return {
          success: true,
          meta: {},
          results,
        }
      },
      async raw() {
        return stmt.raw().all(...params)
      },
      async run() {
        const info = stmt.run(...params)
        return {
          success: true,
          meta: {
            changes: info.changes,
            last_row_id: Number(info.lastInsertRowid),
          },
          results: [],
        }
      },
      async first(column?: string) {
        const row = stmt.get(...params) as Record<string, unknown> | undefined
        if (!row) return null
        return column ? row[column] : row
      },
    }
  }

  return {
    prepare(sqlText: string) {
      return bindStatement(sqlText)
    },
    async batch(statements: Array<ReturnType<typeof bindStatement>>) {
      return Promise.all(statements.map((statement) => statement.all()))
    },
    async exec(sqlText: string) {
      sqlite.exec(sqlText)
      return { count: 0, duration: 0 }
    },
    async dump() {
      return new ArrayBuffer(0)
    },
  }
}

describe('resolveSeedTarget', () => {
  it('defaults to d1-local when NITRO_PRESET is unset and sqlite when NITRO_PRESET is set', () => {
    expect(resolveSeedTarget({ argv: [], env: {} })).toBe('d1-local')
    expect(
      resolveSeedTarget({ argv: [], env: { NITRO_PRESET: 'node_server' } }),
    ).toBe('sqlite')
  })

  it('respects SEED_DB_TARGET and CLI flags over NITRO_PRESET', () => {
    expect(
      resolveSeedTarget({
        argv: [],
        env: { NITRO_PRESET: 'node_server', SEED_DB_TARGET: 'd1-local' },
      }),
    ).toBe('d1-local')
    expect(
      resolveSeedTarget({
        argv: ['--sqlite'],
        env: { SEED_DB_TARGET: 'd1-local' },
      }),
    ).toBe('sqlite')
    expect(
      resolveSeedTarget({
        argv: ['--d1', '--remote'],
        env: { NITRO_PRESET: 'node_server' },
      }),
    ).toBe('d1-remote')
    expect(
      resolveSeedTarget({
        argv: ['--remote'],
        env: {},
      }),
    ).toBe('d1-remote')
  })

  it('rejects conflicting CLI flags or unknown target values', () => {
    expect(() =>
      resolveSeedTarget({ argv: ['--sqlite', '--d1'], env: {} }),
    ).toThrow()
    expect(() =>
      resolveSeedTarget({ argv: [], env: { SEED_DB_TARGET: 'postgres' } }),
    ).toThrow()
  })
})

describe('seedDevUser', () => {
  it('idempotently seeds system roles, admin demo user, and regular user on SQLite', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const first = await seedDevUser({ db, auth })
      expect(first.created).toBe(true)
      expect(first.username).toBe(DEFAULT_SEED_USER.username.toLowerCase())
      expect(first.regularUser.created).toBe(true)
      expect(first.regularUser.username).toBe(
        DEFAULT_SEED_REGULAR_USER.username.toLowerCase(),
      )

      const second = await seedDevUser({ db, auth })
      expect(second.created).toBe(false)
      expect(second.regularUser.created).toBe(false)

      const [{ userTotal }] = await db
        .select({ userTotal: count() })
        .from(schema.user)
      expect(userTotal).toBe(2)

      const roleService = createRoleService(db)
      const roles = await roleService.listRoles()
      expect(roles).toHaveLength(3)
      const adminRole = roles.find((r) => r.code === 'admin')
      const editorRole = roles.find((r) => r.code === 'editor')
      const userRole = roles.find((r) => r.code === 'user')
      expect(adminRole?.isSystem).toBe(true)
      expect(adminRole?.permissions).toEqual(ALL_PERMISSIONS)
      expect(editorRole?.isSystem).toBe(true)
      expect(editorRole?.permissions).toEqual([
        PERMISSIONS.CMS_READ,
        PERMISSIONS.CMS_WRITE,
        PERMISSIONS.CMS_MEDIA,
      ])
      expect(editorRole?.permissions).not.toContain(PERMISSIONS.CMS_PUBLISH)
      expect(userRole?.isSystem).toBe(true)
      expect(userRole?.permissions).toEqual([PERMISSIONS.ACCOUNT_MANAGE])

      const adminSignIn = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: DEFAULT_SEED_USER.username.toUpperCase(),
            password: DEFAULT_SEED_USER.password,
          }),
        }),
      )
      expect(adminSignIn.status).toBe(200)
      const adminCookie = extractCookieHeader(
        adminSignIn.headers.get('set-cookie'),
      )
      const adminSession = await auth.api.getSession({
        headers: new Headers({ cookie: adminCookie }),
      })
      expect(adminSession?.user.role?.code).toBe('admin')
      expect(adminSession?.user.permissions).toEqual(ALL_PERMISSIONS)

      const regularSignIn = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/username', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: DEFAULT_SEED_REGULAR_USER.username,
            password: DEFAULT_SEED_REGULAR_USER.password,
          }),
        }),
      )
      expect(regularSignIn.status).toBe(200)
      const regularCookie = extractCookieHeader(
        regularSignIn.headers.get('set-cookie'),
      )
      const regularSession = await auth.api.getSession({
        headers: new Headers({ cookie: regularCookie }),
      })
      expect(regularSession?.user.role?.code).toBe('user')
      expect(regularSession?.user.permissions).toEqual([
        PERMISSIONS.ACCOUNT_MANAGE,
      ])
    } finally {
      sqlite.close()
    }
  })

  it('upgrades an existing demo user to the admin role on re-seed', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user: userRole } = await roleService.ensureSystemRoles()

      await db.insert(schema.user).values({
        id: 'legacy-demo',
        name: DEFAULT_SEED_USER.name,
        email: DEFAULT_SEED_USER.email,
        username: DEFAULT_SEED_USER.username,
        displayUsername: DEFAULT_SEED_USER.username,
        roleId: userRole.id,
        status: 'active',
      })

      const result = await seedDevUser({ db, auth })
      expect(result.created).toBe(false)
      expect(result.regularUser.created).toBe(true)

      const [demoRow] = await db
        .select()
        .from(schema.user)
        .where(eq(schema.user.id, 'legacy-demo'))
        .limit(1)
      const adminRole = await roleService.getRoleByCode('admin')
      expect(demoRow.roleId).toBe(adminRole?.id)
    } finally {
      sqlite.close()
    }
  })

  it('idempotently seeds roles and both accounts on async D1', async () => {
    const sqlite = new Database(':memory:')
    const sqliteDb = drizzleSqlite(sqlite, { schema })
    migrate(sqliteDb, { migrationsFolder: resolve(process.cwd(), 'drizzle') })

    const d1Client = createInMemoryD1Client(sqlite)
    const db = drizzleD1(
      d1Client as unknown as Parameters<typeof drizzleD1>[0],
      { schema },
    )
    const auth = createAuth({
      db,
      secret: 'test-secret-with-at-least-32-characters',
      baseURL: 'http://localhost:3000',
    })

    try {
      const first = await seedDevUser({ db, auth })
      expect(first.created).toBe(true)
      expect(first.regularUser.created).toBe(true)

      const second = await seedDevUser({ db, auth })
      expect(second.created).toBe(false)
      expect(second.regularUser.created).toBe(false)

      const [{ total }] = await db.select({ total: count() }).from(schema.user)
      expect(total).toBe(2)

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
