// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { createAuthUser } from '#/lib/auth-users'
import { createCmsEntryService } from '#/lib/cms-entry-service'
import type { CmsEntryError } from '#/lib/cms-entry-service'
import {
  createCmsEntryWithAuth,
  deleteCmsEntryWithAuth,
  getCmsEntryWithAuth,
  listCmsEntriesWithAuth,
  updateCmsEntryWithAuth,
} from '#/lib/cms-entry.server'
import { createCmsTaxonomyService } from '#/lib/cms-taxonomy-service'
import { AuthorizationError, SYSTEM_ROLE_CODES } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

async function createCmsTestUsers() {
  const ctx = await createTestAuthContext()
  const roleService = createRoleService(ctx.db)
  await roleService.ensureSystemRoles()

  const adminRole = await roleService.getRoleByCode(SYSTEM_ROLE_CODES.ADMIN)
  const editorRole = await roleService.getRoleByCode(SYSTEM_ROLE_CODES.EDITOR)
  const userRole = await roleService.getRoleByCode(SYSTEM_ROLE_CODES.USER)

  if (!adminRole || !editorRole || !userRole) {
    throw new Error('Expected system roles to exist')
  }

  const adminRes = await createAuthUser({
    auth: ctx.auth,
    db: ctx.db,
    name: 'Admin User',
    email: 'admin@example.com',
    username: 'adminuser',
    password: 'Password123!',
    roleId: adminRole.id,
  })
  const editorRes = await createAuthUser({
    auth: ctx.auth,
    db: ctx.db,
    name: 'Editor User',
    email: 'editor@example.com',
    username: 'editoruser',
    password: 'Password123!',
    roleId: editorRole.id,
  })
  await createAuthUser({
    auth: ctx.auth,
    db: ctx.db,
    name: 'Normal User',
    email: 'normal@example.com',
    username: 'normaluser',
    password: 'Password123!',
    roleId: userRole.id,
  })

  const adminSignIn = await ctx.auth.api.signInUsername({
    asResponse: true,
    body: { username: 'adminuser', password: 'Password123!' },
  })
  const editorSignIn = await ctx.auth.api.signInUsername({
    asResponse: true,
    body: { username: 'editoruser', password: 'Password123!' },
  })
  const viewerSignIn = await ctx.auth.api.signInUsername({
    asResponse: true,
    body: { username: 'normaluser', password: 'Password123!' },
  })

  return {
    ...ctx,
    adminId: adminRes.id,
    editorId: editorRes.id,
    adminHeaders: new Headers({
      cookie: extractCookieHeader(adminSignIn.headers.get('set-cookie')),
    }),
    editorHeaders: new Headers({
      cookie: extractCookieHeader(editorSignIn.headers.get('set-cookie')),
    }),
    viewerHeaders: new Headers({
      cookie: extractCookieHeader(viewerSignIn.headers.get('set-cookie')),
    }),
  }
}

describe('cms entry service', () => {
  it('creates entries with auto-slug, taxonomies, cover asset, and enforces (type, slug) uniqueness', async () => {
    const ctx = await createTestAuthContext()

    try {
      const taxonomy = createCmsTaxonomyService(ctx.db)
      const category = await taxonomy.createCategory({ name: 'Guides' })
      const tagA = await taxonomy.createTag({ name: 'TypeScript' })
      const tagB = await taxonomy.createTag({ name: 'Cloudflare' })

      const assetId = 'asset-cover-1'
      await ctx.db.insert(schema.mediaAsset).values({
        id: assetId,
        storageKey: 'cms/cover.png',
        url: '/api/files/cms/cover.png',
        filename: 'cover.png',
        mimeType: 'image/png',
        size: 1024,
        alt: 'Cover',
      })

      const service = createCmsEntryService(ctx.db)
      const createdPost = await service.createEntry(
        {
          type: 'post',
          title: 'Hello World Post',
          excerpt: 'Short summary',
          content: '# Hello\n\nBody text',
          status: 'draft',
          categoryId: category.id,
          tagIds: [tagA.id, tagB.id],
          coverAssetId: assetId,
          metaTitle: 'SEO Title',
          metaDescription: 'SEO Description',
        },
        { authorId: null },
      )

      expect(createdPost.slug).toBe('hello-world-post')
      expect(createdPost.category?.id).toBe(category.id)
      expect(createdPost.tags.map((t) => t.id).sort()).toEqual(
        [tagA.id, tagB.id].sort(),
      )
      expect(createdPost.coverAsset?.id).toBe(assetId)
      expect(createdPost.metaTitle).toBe('SEO Title')
      expect(createdPost.metaDescription).toBe('SEO Description')

      const createdPage = await service.createEntry(
        {
          type: 'page',
          title: 'About',
          slug: 'hello-world-post',
          content: 'Page body',
          status: 'draft',
        },
        { authorId: null },
      )
      expect(createdPage.type).toBe('page')
      expect(createdPage.slug).toBe('hello-world-post')

      await expect(
        service.createEntry(
          {
            type: 'post',
            title: 'Duplicate Slug Post',
            slug: 'hello-world-post',
            content: 'Conflict',
            status: 'draft',
          },
          { authorId: null },
        ),
      ).rejects.toMatchObject({
        name: 'CmsEntryError',
        code: 'CONFLICT',
        status: 409,
      } satisfies Partial<CmsEntryError>)
    } finally {
      ctx.sqlite.close()
    }
  })

  it('preserves entry with authorId set to null when author user is deleted', async () => {
    const { sqlite, db, editorId } = await createCmsTestUsers()

    try {
      const service = createCmsEntryService(db)
      const created = await service.createEntry(
        {
          type: 'post',
          title: 'Authored Post',
          content: 'Written by editor',
          status: 'draft',
        },
        { authorId: editorId },
      )
      expect(created.authorId).toBe(editorId)

      await db.delete(schema.user).where(eq(schema.user.id, editorId))

      const fetched = await service.getEntryById(created.id)
      expect(fetched.authorId).toBeNull()
      expect(fetched.author).toBeNull()
    } finally {
      sqlite.close()
    }
  })

  it('enforces cms:read, cms:write, and cms:publish RBAC across server handlers', async () => {
    const { sqlite, db, auth, adminHeaders, editorHeaders, viewerHeaders } =
      await createCmsTestUsers()

    try {
      await expect(
        listCmsEntriesWithAuth(viewerHeaders, {}, { db, auth }),
      ).rejects.toThrow(AuthorizationError)

      await expect(
        createCmsEntryWithAuth(
          editorHeaders,
          {
            type: 'post',
            title: 'Editor Cannot Publish',
            content: 'Body',
            status: 'published',
          },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)

      const draft = await createCmsEntryWithAuth(
        editorHeaders,
        {
          type: 'post',
          title: 'Editor Draft',
          content: 'Draft body',
          status: 'draft',
        },
        { db, auth },
      )
      expect(draft.status).toBe('draft')

      await expect(
        updateCmsEntryWithAuth(
          editorHeaders,
          {
            id: draft.id,
            type: 'post',
            title: 'Editor Draft',
            slug: draft.slug,
            content: 'Draft body',
            status: 'published',
          },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)

      const published = await updateCmsEntryWithAuth(
        adminHeaders,
        {
          id: draft.id,
          type: 'post',
          title: 'Published Post',
          slug: draft.slug,
          content: 'Updated body',
          status: 'published',
          publishedAt: '2026-12-20T10:00:00.000Z',
        },
        { db, auth },
      )
      expect(published.status).toBe('published')
      expect(published.publishedAt).toBe('2026-12-20T10:00:00.000Z')

      await expect(
        updateCmsEntryWithAuth(
          editorHeaders,
          {
            id: draft.id,
            type: 'post',
            title: 'Published Post Edited',
            slug: draft.slug,
            content: 'Updated body 2',
            status: 'published',
            publishedAt: '2026-12-25T10:00:00.000Z',
          },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)

      await expect(
        updateCmsEntryWithAuth(
          editorHeaders,
          {
            id: draft.id,
            type: 'post',
            title: 'Published Post',
            slug: draft.slug,
            content: 'Updated body',
            status: 'draft',
          },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)

      await expect(
        updateCmsEntryWithAuth(
          editorHeaders,
          {
            id: draft.id,
            type: 'post',
            title: 'Published Post',
            slug: draft.slug,
            content: 'Updated body',
            status: 'archived',
          },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)

      const archived = await updateCmsEntryWithAuth(
        adminHeaders,
        {
          id: draft.id,
          type: 'post',
          title: 'Published Post',
          slug: draft.slug,
          content: 'Updated body',
          status: 'archived',
        },
        { db, auth },
      )
      expect(archived.status).toBe('archived')

      await expect(
        updateCmsEntryWithAuth(
          editorHeaders,
          {
            id: draft.id,
            type: 'post',
            title: 'Published Post',
            slug: draft.slug,
            content: 'Updated body',
            status: 'draft',
          },
          { db, auth },
        ),
      ).rejects.toThrow(AuthorizationError)

      const fetched = await getCmsEntryWithAuth(
        editorHeaders,
        { id: draft.id },
        { db, auth },
      )
      expect(fetched.id).toBe(draft.id)

      const listed = await listCmsEntriesWithAuth(
        editorHeaders,
        { search: 'Published', status: 'archived' },
        { db, auth },
      )
      expect(listed.items).toHaveLength(1)

      await expect(
        deleteCmsEntryWithAuth(editorHeaders, { id: draft.id }, { db, auth }),
      ).rejects.toThrow(AuthorizationError)

      const deleted = await deleteCmsEntryWithAuth(
        adminHeaders,
        { id: draft.id },
        { db, auth },
      )
      expect(deleted).toEqual({ deleted: true, id: draft.id })
    } finally {
      sqlite.close()
    }
  })
})
