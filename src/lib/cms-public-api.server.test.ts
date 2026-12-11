// @vitest-environment node
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { createAuthUser } from '#/lib/auth-users'
import { createCmsEntryService } from '#/lib/cms-entry-service'
import {
  handlePublicCategoriesApiRequest,
  handlePublicPageBySlugApiRequest,
  handlePublicPostBySlugApiRequest,
  handlePublicPostsApiRequest,
  handlePublicTagsApiRequest,
} from '#/lib/cms-public-api.server'
import { getPublicEntryWithPreview } from '#/lib/cms-public.server'
import { createCmsTaxonomyService } from '#/lib/cms-taxonomy-service'
import { SYSTEM_ROLE_CODES } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

async function setupCmsPublicTestData() {
  const ctx = await createTestAuthContext()
  const roleService = createRoleService(ctx.db)
  await roleService.ensureSystemRoles()

  const adminRole = await roleService.getRoleByCode(SYSTEM_ROLE_CODES.ADMIN)
  const editorRole = await roleService.getRoleByCode(SYSTEM_ROLE_CODES.EDITOR)
  const userRole = await roleService.getRoleByCode(SYSTEM_ROLE_CODES.USER)
  if (!adminRole || !editorRole || !userRole) {
    throw new Error('Expected system roles to exist')
  }

  const adminUser = await createAuthUser({
    auth: ctx.auth,
    db: ctx.db,
    name: 'Admin User',
    email: 'admin@example.com',
    username: 'adminuser',
    password: 'Password123!',
    roleId: adminRole.id,
  })
  await createAuthUser({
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

  const editorSignIn = await ctx.auth.api.signInUsername({
    asResponse: true,
    body: { username: 'editoruser', password: 'Password123!' },
  })
  const viewerSignIn = await ctx.auth.api.signInUsername({
    asResponse: true,
    body: { username: 'normaluser', password: 'Password123!' },
  })

  const taxonomyService = createCmsTaxonomyService(ctx.db)
  const entryService = createCmsEntryService(ctx.db)

  const techCat = await taxonomyService.createCategory({
    name: '技术',
    slug: 'tech',
    description: '技术文章',
  })
  const lifeCat = await taxonomyService.createCategory({
    name: '随笔',
    slug: 'life',
  })
  const tsTag = await taxonomyService.createTag({
    name: 'TypeScript',
    slug: 'typescript',
  })
  const cfTag = await taxonomyService.createTag({
    name: 'Cloudflare',
    slug: 'cloudflare',
  })

  const now = new Date()
  const past = new Date(now.getTime() - 60_000)
  const future = new Date(now.getTime() + 86_400_000)

  await entryService.createEntry(
    {
      type: 'post',
      title: 'Published Post 1',
      slug: 'published-post-1',
      excerpt: 'First published post',
      content: '# Hello TS',
      status: 'published',
      publishedAt: past.toISOString(),
      categoryId: techCat.id,
      tagIds: [tsTag.id, cfTag.id],
    },
    { authorId: adminUser.id },
  )
  const post2 = await entryService.createEntry(
    {
      type: 'post',
      title: 'Published Post 2 (Null PublishedAt)',
      slug: 'published-post-2',
      excerpt: 'Second published post',
      content: '# Null date',
      status: 'published',
      publishedAt: null,
      categoryId: lifeCat.id,
      tagIds: [cfTag.id],
    },
    { authorId: adminUser.id },
  )
  await ctx.db
    .update(schema.cmsEntry)
    .set({ publishedAt: null })
    .where(eq(schema.cmsEntry.id, post2.id))
  await entryService.createEntry(
    {
      type: 'post',
      title: 'Draft Post',
      slug: 'draft-post',
      content: '# Secret Draft',
      status: 'draft',
      categoryId: techCat.id,
      tagIds: [tsTag.id],
    },
    { authorId: adminUser.id },
  )
  await entryService.createEntry(
    {
      type: 'post',
      title: 'Archived Post',
      slug: 'archived-post',
      content: '# Archived',
      status: 'archived',
      publishedAt: past.toISOString(),
    },
    { authorId: adminUser.id },
  )
  await entryService.createEntry(
    {
      type: 'post',
      title: 'Scheduled Post',
      slug: 'scheduled-post',
      content: '# Future Post',
      status: 'published',
      publishedAt: future.toISOString(),
      categoryId: techCat.id,
    },
    { authorId: adminUser.id },
  )

  await entryService.createEntry(
    {
      type: 'page',
      title: 'About Page',
      slug: 'about',
      content: '# About Us',
      status: 'published',
      publishedAt: past.toISOString(),
    },
    { authorId: adminUser.id },
  )
  await entryService.createEntry(
    {
      type: 'page',
      title: 'Draft Page',
      slug: 'draft-page',
      content: '# Draft Page',
      status: 'draft',
    },
    { authorId: adminUser.id },
  )

  return {
    ...ctx,
    now,
    editorHeaders: new Headers({
      cookie: extractCookieHeader(editorSignIn.headers.get('set-cookie')),
    }),
    viewerHeaders: new Headers({
      cookie: extractCookieHeader(viewerSignIn.headers.get('set-cookie')),
    }),
  }
}

describe('cms public API and preview auth', () => {
  it('returns only published and due posts on GET /api/cms/posts with cache headers', async () => {
    const ctx = await setupCmsPublicTestData()
    try {
      const response = await handlePublicPostsApiRequest(
        new Request('http://localhost/api/cms/posts'),
        { db: ctx.db, now: ctx.now },
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('Cache-Control')).toContain('public')

      const data = await response.json<{
        total: number
        items: Array<{ slug: string }>
      }>()
      expect(data.total).toBe(2)
      expect(data.items.map((item) => item.slug)).toEqual([
        'published-post-2',
        'published-post-1',
      ])
    } finally {
      ctx.sqlite.close()
    }
  })

  it('filters posts by category slug, tag slug, search, and pagination', async () => {
    const ctx = await setupCmsPublicTestData()
    try {
      const catRes = await handlePublicPostsApiRequest(
        new Request('http://localhost/api/cms/posts?category=tech'),
        { db: ctx.db, now: ctx.now },
      )
      const catData = await catRes.json<{
        total: number
        items: Array<{ slug: string }>
      }>()
      expect(catData.total).toBe(1)
      expect(catData.items[0].slug).toBe('published-post-1')

      const tagRes = await handlePublicPostsApiRequest(
        new Request('http://localhost/api/cms/posts?tag=cloudflare&page=1&pageSize=1'),
        { db: ctx.db, now: ctx.now },
      )
      const tagData = await tagRes.json<{
        total: number
        totalPages: number
        items: Array<{ slug: string }>
      }>()
      expect(tagData.total).toBe(2)
      expect(tagData.totalPages).toBe(2)
      expect(tagData.items).toHaveLength(1)

      const searchRes = await handlePublicPostsApiRequest(
        new Request('http://localhost/api/cms/posts?search=Null'),
        { db: ctx.db, now: ctx.now },
      )
      const searchData = await searchRes.json<{
        total: number
        items: Array<{ slug: string }>
      }>()
      expect(searchData.total).toBe(1)
      expect(searchData.items[0].slug).toBe('published-post-2')
    } finally {
      ctx.sqlite.close()
    }
  })

  it('returns 200 for published post/page by slug and 404 for draft, archived, future, or missing', async () => {
    const ctx = await setupCmsPublicTestData()
    try {
      const okPost = await handlePublicPostBySlugApiRequest('published-post-1', {
        db: ctx.db,
        now: ctx.now,
      })
      expect(okPost.status).toBe(200)
      expect(okPost.headers.get('Cache-Control')).toContain('public')
      const postBody = await okPost.json<{ slug: string }>()
      expect(postBody.slug).toBe('published-post-1')

      for (const hiddenSlug of ['draft-post', 'archived-post', 'scheduled-post', 'non-existent']) {
        const res = await handlePublicPostBySlugApiRequest(hiddenSlug, {
          db: ctx.db,
          now: ctx.now,
        })
        expect(res.status).toBe(404)
      }

      const okPage = await handlePublicPageBySlugApiRequest('about', {
        db: ctx.db,
        now: ctx.now,
      })
      expect(okPage.status).toBe(200)
      const pageBody = await okPage.json<{ slug: string }>()
      expect(pageBody.slug).toBe('about')

      const draftPage = await handlePublicPageBySlugApiRequest('draft-page', {
        db: ctx.db,
        now: ctx.now,
      })
      expect(draftPage.status).toBe(404)
    } finally {
      ctx.sqlite.close()
    }
  })

  it('returns categories and tags with published post counts', async () => {
    const ctx = await setupCmsPublicTestData()
    try {
      const catRes = await handlePublicCategoriesApiRequest({
        db: ctx.db,
        now: ctx.now,
      })
      expect(catRes.status).toBe(200)
      expect(catRes.headers.get('Cache-Control')).toContain('public')
      const catBody = await catRes.json<{
        items: Array<{ slug: string; postCount: number }>
      }>()
      const tech = catBody.items.find((c) => c.slug === 'tech')
      expect(tech?.postCount).toBe(1)

      const tagRes = await handlePublicTagsApiRequest({
        db: ctx.db,
        now: ctx.now,
      })
      expect(tagRes.status).toBe(200)
      expect(tagRes.headers.get('Cache-Control')).toContain('public')
      const tagBody = await tagRes.json<{
        items: Array<{ slug: string; postCount: number }>
      }>()
      const cf = tagBody.items.find((t) => t.slug === 'cloudflare')
      expect(cf?.postCount).toBe(2)
    } finally {
      ctx.sqlite.close()
    }
  })

  it('allows draft/scheduled/archived preview only for authenticated sessions with cms:read', async () => {
    const ctx = await setupCmsPublicTestData()
    try {
      // Unauthenticated preview -> null
      const unauthDraft = await getPublicEntryWithPreview(
        new Headers(),
        { type: 'post', slug: 'draft-post', preview: true },
        { db: ctx.db, auth: ctx.auth, now: ctx.now },
      )
      expect(unauthDraft).toBeNull()

      // Authenticated without cms:read -> null
      const viewerDraft = await getPublicEntryWithPreview(
        ctx.viewerHeaders,
        { type: 'post', slug: 'draft-post', preview: true },
        { db: ctx.db, auth: ctx.auth, now: ctx.now },
      )
      expect(viewerDraft).toBeNull()

      // Authenticated with cms:read (editor) -> allowed
      const editorDraft = await getPublicEntryWithPreview(
        ctx.editorHeaders,
        { type: 'post', slug: 'draft-post', preview: true },
        { db: ctx.db, auth: ctx.auth, now: ctx.now },
      )
      expect(editorDraft).not.toBeNull()
      expect(editorDraft?.isPreview).toBe(true)
      expect(editorDraft?.entry.slug).toBe('draft-post')

      const editorScheduled = await getPublicEntryWithPreview(
        ctx.editorHeaders,
        { type: 'post', slug: 'scheduled-post', preview: true },
        { db: ctx.db, auth: ctx.auth, now: ctx.now },
      )
      expect(editorScheduled?.isPreview).toBe(true)
      expect(editorScheduled?.entry.slug).toBe('scheduled-post')
    } finally {
      ctx.sqlite.close()
    }
  })
})
