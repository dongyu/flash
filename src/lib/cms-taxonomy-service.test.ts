// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { createAuthUser } from '#/lib/auth-users'
import { AuthorizationError, PERMISSIONS } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import {
  CmsTaxonomyError,
  createCmsTaxonomyService,
} from '#/lib/cms-taxonomy-service'
import {
  createCategoryWithAuth,
  createTagWithAuth,
  deleteCategoryWithAuth,
  deleteTagWithAuth,
  listCategoriesWithAuth,
  listTagsWithAuth,
  updateCategoryWithAuth,
  updateTagWithAuth,
} from '#/lib/cms-taxonomy.server'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

describe('cmsTaxonomyService', () => {
  it('creates categories with auto-generated slugs and enforces unique name and slug', async () => {
    const { sqlite, db } = createTestAuthContext()
    try {
      const service = createCmsTaxonomyService(db)

      const tech = await service.createCategory({
        name: 'Tech News & Guides',
        description: 'Articles about technology',
      })
      expect(tech.name).toBe('Tech News & Guides')
      expect(tech.slug).toBe('tech-news-guides')
      expect(tech.description).toBe('Articles about technology')

      const cjk = await service.createCategory({
        name: '技术随笔',
      })
      expect(cjk.name).toBe('技术随笔')
      expect(cjk.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      expect(cjk.description).toBeNull()

      const list = await service.listCategories()
      expect(list).toHaveLength(2)

      await expect(
        service.createCategory({ name: 'Tech News & Guides', slug: 'other' }),
      ).rejects.toMatchObject({
        name: 'CmsTaxonomyError',
        code: 'CONFLICT',
        status: 409,
      })

      await expect(
        service.createCategory({
          name: 'Another Name',
          slug: 'tech-news-guides',
        }),
      ).rejects.toBeInstanceOf(CmsTaxonomyError)
    } finally {
      sqlite.close()
    }
  })

  it('updates and deletes categories and detaches associated cms_entry rows', async () => {
    const { sqlite, db } = createTestAuthContext()
    try {
      const service = createCmsTaxonomyService(db)
      const catA = await service.createCategory({ name: 'Category A' })
      const catB = await service.createCategory({ name: 'Category B' })

      const updated = await service.updateCategory({
        id: catA.id,
        name: 'Category A Updated',
        slug: 'category-a-custom',
        description: 'Updated description',
      })
      expect(updated.name).toBe('Category A Updated')
      expect(updated.slug).toBe('category-a-custom')
      expect(updated.description).toBe('Updated description')

      await expect(
        service.updateCategory({
          id: catA.id,
          name: 'Category B',
          slug: 'category-a-custom',
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT', status: 409 })

      await db.insert(schema.cmsEntry).values({
        id: 'entry-1',
        type: 'post',
        title: 'Hello',
        slug: 'hello',
        content: 'Body',
        status: 'draft',
        categoryId: catA.id,
      })

      const deleted = await service.deleteCategory({ id: catA.id })
      expect(deleted).toEqual({ deleted: true, id: catA.id })

      const [entry] = await db
        .select()
        .from(schema.cmsEntry)
        .where(eq(schema.cmsEntry.id, 'entry-1'))
      expect(entry.categoryId).toBeNull()
      expect(catB.id).toBeTruthy()

      await expect(
        service.deleteCategory({ id: 'missing-id' }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 })
    } finally {
      sqlite.close()
    }
  })

  it('creates, lists, updates, and deletes tags and removes cms_entry_tag associations', async () => {
    const { sqlite, db } = createTestAuthContext()
    try {
      const service = createCmsTaxonomyService(db)

      const tag1 = await service.createTag({ name: 'TypeScript' })
      const tag2 = await service.createTag({ name: '前端框架' })
      expect(tag1.slug).toBe('typescript')
      expect(tag2.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

      const tags = await service.listTags()
      expect(tags).toHaveLength(2)

      await expect(
        service.createTag({ name: 'TypeScript', slug: 'ts-alt' }),
      ).rejects.toMatchObject({ code: 'CONFLICT', status: 409 })

      const updated = await service.updateTag({
        id: tag1.id,
        name: 'TS',
        slug: 'ts',
      })
      expect(updated.name).toBe('TS')
      expect(updated.slug).toBe('ts')

      await db.insert(schema.cmsEntry).values({
        id: 'entry-2',
        type: 'post',
        title: 'Tagged Post',
        slug: 'tagged-post',
        content: 'Body',
        status: 'draft',
      })
      await db.insert(schema.cmsEntryTag).values({
        entryId: 'entry-2',
        tagId: tag1.id,
      })

      const deleted = await service.deleteTag({ id: tag1.id })
      expect(deleted).toEqual({ deleted: true, id: tag1.id })

      const remainingLinks = await db
        .select()
        .from(schema.cmsEntryTag)
        .where(eq(schema.cmsEntryTag.tagId, tag1.id))
      expect(remainingLinks).toHaveLength(0)
    } finally {
      sqlite.close()
    }
  })

  it('enforces cms:read for listing and cms:write for mutations in *WithAuth handlers', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { editor, user } = await roleService.ensureSystemRoles()
      const readerRole = await roleService.createRole({
        code: 'cms_reader',
        name: 'CMS Reader',
        permissions: [PERMISSIONS.CMS_READ],
      })

      await createAuthUser({
        auth,
        db,
        username: 'plainuser',
        password: 'Password123!',
        roleId: user.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'readeruser',
        password: 'Password123!',
        roleId: readerRole.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'editoruser',
        password: 'Password123!',
        roleId: editor.id,
      })

      const signInHeaders = async (username: string) => {
        const res = await auth.api.signInUsername({
          body: { username, password: 'Password123!' },
          asResponse: true,
        })
        return new Headers({
          cookie: extractCookieHeader(res.headers.get('set-cookie')),
        })
      }

      const emptyHeaders = new Headers()
      await expect(
        listCategoriesWithAuth(emptyHeaders, { db, auth }),
      ).rejects.toMatchObject({
        name: 'AuthorizationError',
        code: 'UNAUTHORIZED',
        status: 401,
      })

      const plainHeaders = await signInHeaders('plainuser')
      await expect(
        listTagsWithAuth(plainHeaders, { db, auth }),
      ).rejects.toMatchObject({
        name: 'AuthorizationError',
        code: 'FORBIDDEN',
        status: 403,
      })

      const readerHeaders = await signInHeaders('readeruser')
      expect(await listCategoriesWithAuth(readerHeaders, { db, auth })).toEqual(
        [],
      )
      expect(await listTagsWithAuth(readerHeaders, { db, auth })).toEqual([])
      await expect(
        createCategoryWithAuth(readerHeaders, { name: 'News' }, { db, auth }),
      ).rejects.toBeInstanceOf(AuthorizationError)
      await expect(
        createTagWithAuth(readerHeaders, { name: 'React' }, { db, auth }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 })

      const editorHeaders = await signInHeaders('editoruser')
      const category = await createCategoryWithAuth(
        editorHeaders,
        { name: 'Guides' },
        { db, auth },
      )
      const updatedCategory = await updateCategoryWithAuth(
        editorHeaders,
        { id: category.id, name: 'Guides v2' },
        { db, auth },
      )
      expect(updatedCategory.name).toBe('Guides v2')

      const tag = await createTagWithAuth(
        editorHeaders,
        { name: 'Drizzle' },
        { db, auth },
      )
      const updatedTag = await updateTagWithAuth(
        editorHeaders,
        { id: tag.id, name: 'Drizzle ORM' },
        { db, auth },
      )
      expect(updatedTag.name).toBe('Drizzle ORM')

      expect(
        await deleteCategoryWithAuth(
          editorHeaders,
          { id: category.id },
          { db, auth },
        ),
      ).toEqual({ deleted: true, id: category.id })
      expect(
        await deleteTagWithAuth(editorHeaders, { id: tag.id }, { db, auth }),
      ).toEqual({ deleted: true, id: tag.id })
    } finally {
      sqlite.close()
    }
  })
})
