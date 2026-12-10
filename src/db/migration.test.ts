// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import Database from 'better-sqlite3'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'

function splitDrizzleStatements(sqlContent: string): Array<string> {
  return sqlContent
    .split('--> statement-breakpoint')
    .map((part) => part.trim())
    .filter(Boolean)
}

describe('RBAC Drizzle migration', () => {
  it('safely backfills existing users to active user role when migrating from 0000 with foreign keys enabled', () => {
    const sqlite = new Database(':memory:')
    sqlite.pragma('foreign_keys = ON')

    try {
      const m0000 = readFileSync(
        resolve(process.cwd(), 'drizzle/0000_slimy_kid_colt.sql'),
        'utf8',
      )
      for (const stmt of splitDrizzleStatements(m0000)) {
        sqlite.exec(stmt)
      }

      sqlite
        .prepare(
          `INSERT INTO user (id, name, email, email_verified, username, display_username)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          'legacy-1',
          'Legacy User',
          'legacy@flash.local',
          1,
          'legacy',
          'Legacy',
        )

      const m0001 = readFileSync(
        resolve(process.cwd(), 'drizzle/0001_whole_salo.sql'),
        'utf8',
      )
      for (const stmt of splitDrizzleStatements(m0001)) {
        sqlite.exec(stmt)
      }

      const db = drizzle(sqlite, { schema })
      const [legacyUser] = db
        .select()
        .from(schema.user)
        .where(eq(schema.user.id, 'legacy-1'))
        .all()

      expect(legacyUser).toBeDefined()
      expect(legacyUser.status).toBe('active')
      expect(legacyUser.phone).toBeNull()
      expect(legacyUser.roleId).toBeTruthy()

      const [assignedRole] = db
        .select()
        .from(schema.role)
        .where(eq(schema.role.id, legacyUser.roleId!))
        .all()

      expect(assignedRole).toMatchObject({
        code: 'user',
        isSystem: true,
      })

      const permissions = db
        .select()
        .from(schema.rolePermission)
        .where(eq(schema.rolePermission.roleId, assignedRole.id))
        .all()
      expect(permissions.map((p) => p.permission)).toContain('account:manage')
    } finally {
      sqlite.close()
    }
  })

  it('allows multiple null phones while enforcing uniqueness on non-null phones', () => {
    const sqlite = new Database(':memory:')
    sqlite.pragma('foreign_keys = ON')

    try {
      const db = drizzle(sqlite, { schema })
      migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') })

      db.insert(schema.user)
        .values([
          {
            id: 'u-1',
            name: 'User 1',
            email: 'u1@flash.local',
            username: 'u1',
            phone: null,
          },
          {
            id: 'u-2',
            name: 'User 2',
            email: 'u2@flash.local',
            username: 'u2',
            phone: null,
          },
        ])
        .run()

      db.insert(schema.user)
        .values({
          id: 'u-3',
          name: 'User 3',
          email: 'u3@flash.local',
          username: 'u3',
          phone: '13800138000',
        })
        .run()

      expect(() =>
        db
          .insert(schema.user)
          .values({
            id: 'u-4',
            name: 'User 4',
            email: 'u4@flash.local',
            username: 'u4',
            phone: '13800138000',
          })
          .run(),
      ).toThrow()
    } finally {
      sqlite.close()
    }
  })
})
