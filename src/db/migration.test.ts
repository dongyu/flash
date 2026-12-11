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

  it('creates CMS tables with (type, slug) uniqueness, taxonomy unique constraints, and authorId set-null on user delete', () => {
    const sqlite = new Database(':memory:')
    sqlite.pragma('foreign_keys = ON')

    try {
      const db = drizzle(sqlite, { schema })
      migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') })

      db.insert(schema.user)
        .values({
          id: 'author-1',
          name: 'Author One',
          email: 'author1@flash.local',
          username: 'author1',
        })
        .run()

      db.insert(schema.cmsCategory)
        .values({
          id: 'cat-1',
          name: 'Engineering',
          slug: 'engineering',
        })
        .run()

      expect(() =>
        db
          .insert(schema.cmsCategory)
          .values({
            id: 'cat-2',
            name: 'Engineering',
            slug: 'engineering-2',
          })
          .run(),
      ).toThrow()

      expect(() =>
        db
          .insert(schema.cmsCategory)
          .values({
            id: 'cat-3',
            name: 'Engineering 3',
            slug: 'engineering',
          })
          .run(),
      ).toThrow()

      db.insert(schema.cmsTag)
        .values({
          id: 'tag-1',
          name: 'TypeScript',
          slug: 'typescript',
        })
        .run()

      expect(() =>
        db
          .insert(schema.cmsTag)
          .values({
            id: 'tag-2',
            name: 'TypeScript',
            slug: 'ts',
          })
          .run(),
      ).toThrow()

      expect(() =>
        db
          .insert(schema.cmsTag)
          .values({
            id: 'tag-3',
            name: 'TS',
            slug: 'typescript',
          })
          .run(),
      ).toThrow()

      db.insert(schema.mediaAsset)
        .values({
          id: 'asset-1',
          storageKey: 'cms/hero.png',
          url: '/api/files/cms/hero.png',
          filename: 'hero.png',
          mimeType: 'image/png',
          size: 1024,
          uploadedById: 'author-1',
        })
        .run()

      db.insert(schema.cmsEntry)
        .values([
          {
            id: 'entry-post',
            type: 'post',
            title: 'About Post',
            slug: 'about',
            content: '# Post',
            status: 'draft',
            categoryId: 'cat-1',
            coverAssetId: 'asset-1',
            authorId: 'author-1',
          },
          {
            id: 'entry-page',
            type: 'page',
            title: 'About Page',
            slug: 'about',
            content: '# Page',
            status: 'published',
            authorId: 'author-1',
          },
        ])
        .run()

      expect(() =>
        db
          .insert(schema.cmsEntry)
          .values({
            id: 'entry-post-dup',
            type: 'post',
            title: 'Duplicate Post Slug',
            slug: 'about',
            content: '',
          })
          .run(),
      ).toThrow()

      db.insert(schema.cmsEntryTag)
        .values({
          entryId: 'entry-post',
          tagId: 'tag-1',
        })
        .run()

      db.delete(schema.user).where(eq(schema.user.id, 'author-1')).run()

      const [preservedEntry] = db
        .select()
        .from(schema.cmsEntry)
        .where(eq(schema.cmsEntry.id, 'entry-post'))
        .all()
      expect(preservedEntry).toBeDefined()
      expect(preservedEntry.authorId).toBeNull()

      const [preservedAsset] = db
        .select()
        .from(schema.mediaAsset)
        .where(eq(schema.mediaAsset.id, 'asset-1'))
        .all()
      expect(preservedAsset).toBeDefined()
      expect(preservedAsset.uploadedById).toBeNull()

      db.delete(schema.cmsEntry).where(eq(schema.cmsEntry.id, 'entry-post')).run()
      const remainingEntryTags = db.select().from(schema.cmsEntryTag).all()
      expect(remainingEntryTags).toHaveLength(0)
    } finally {
      sqlite.close()
    }
  })
})
