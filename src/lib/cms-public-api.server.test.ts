import { describe, expect, it } from 'vitest'

import { createAuthUser } from '#/lib/auth-users'
import { createCmsEntryService } from '#/lib/cms-entry-service'
import {
  handlePublicCategoriesApiRequest,
  handlePublicEntriesApiRequest,
  handlePublicEntryByIdApiRequest,
  handlePublicTagsApiRequest,
} from '#/lib/cms-public-api.server'
import { createCmsTaxonomyService } from '#/lib/cms-taxonomy-service'
import { createRoleService } from '#/lib/role-service'
import { createTestAuthContext } from '#/test/auth-sqlite'

describe('cms public API', () => {
  it('serves only published entries, filters by category/tag/search, and sets cache headers', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin } = await roleService.ensureSystemRoles()

      const author = await createAuthUser({
        auth,
        db,
        username: 'pubauthor',
        password: 'Password123!',
        name: 'Public Author',
        roleId: admin.id,
      })

      const taxonomyService = createCmsTaxonomyService(db)
      const techCategory = await taxonomyService.createCategory({
        name: 'Engineering',
        slug: 'engineering',
      })
      const emptyCategory = await taxonomyService.createCategory({
        name: 'Announcements',
        slug: 'announcements',
      })
      const tsTag = await taxonomyService.createTag({
        name: 'TypeScript',
        slug: 'typescript',
      })

      const entryService = createCmsEntryService(db)

      const publishedOne = await entryService.createEntry(
        {
          title: 'Published Guide',
          content: '<p>Hello world</p>',
          status: 'published',
          categoryId: techCategory.id,
          tagIds: [tsTag.id],
        },
        { authorId: author.id },
      )

      const draftEntry = await entryService.createEntry(
        {
          title: 'Draft Entry',
          content: '<p>Secret draft</p>',
          status: 'draft',
          categoryId: techCategory.id,
          tagIds: [tsTag.id],
        },
        { authorId: author.id },
      )

      const archivedEntry = await entryService.createEntry(
        {
          title: 'Archived Entry',
          content: '<p>Old content</p>',
          status: 'archived',
        },
        { authorId: author.id },
      )

      const listResponse = await handlePublicEntriesApiRequest(
        new Request('http://localhost/api/cms/entries'),
        { db },
      )
      expect(listResponse.status).toBe(200)
      expect(listResponse.headers.get('Cache-Control')).toContain('public')
      const listJson = await listResponse.json<{
        total: number
        items: Array<{ id: string }>
      }>()
      expect(listJson.total).toBe(1)
      expect(listJson.items.map((item) => item.id)).toEqual([
        publishedOne.id,
      ])

      const filteredResponse = await handlePublicEntriesApiRequest(
        new Request(
          'http://localhost/api/cms/entries?category=engineering&tag=typescript&search=Guide',
        ),
        { db },
      )
      const filteredJson = await filteredResponse.json<{ total: number }>()
      expect(filteredJson.total).toBe(1)

      const detailResponse = await handlePublicEntryByIdApiRequest(
        publishedOne.id,
        { db },
      )
      expect(detailResponse.status).toBe(200)
      const detailJson = await detailResponse.json<{ title: string }>()
      expect(detailJson.title).toBe('Published Guide')

      const draftResponse = await handlePublicEntryByIdApiRequest(
        draftEntry.id,
        { db },
      )
      expect(draftResponse.status).toBe(404)
      expect(draftResponse.headers.get('Cache-Control')).toBe('no-store')

      const archivedResponse = await handlePublicEntryByIdApiRequest(
        archivedEntry.id,
        { db },
      )
      expect(archivedResponse.status).toBe(404)

      const categoriesResponse = await handlePublicCategoriesApiRequest({ db })
      const categoriesJson = await categoriesResponse.json<{
        items: Array<{ id: string; postCount: number }>
      }>()
      const engCat = categoriesJson.items.find(
        (cat) => cat.id === techCategory.id,
      )
      const emptyCat = categoriesJson.items.find(
        (cat) => cat.id === emptyCategory.id,
      )
      expect(engCat?.postCount).toBe(1)
      expect(emptyCat?.postCount).toBe(0)

      const tagsResponse = await handlePublicTagsApiRequest({ db })
      const tagsJson = await tagsResponse.json<{
        items: Array<{ postCount: number }>
      }>()
      expect(tagsJson.items[0]?.postCount).toBe(1)
    } finally {
      sqlite.close()
    }
  })
})
