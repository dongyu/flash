import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import * as schema from '#/db/schema'
import { createAuthUser } from '#/lib/auth-users'
import { createCmsEntryService } from '#/lib/cms-entry-service'
import {
  createCmsEntryWithAuth,
  deleteCmsEntryWithAuth,
  getCmsEntryWithAuth,
  listCmsEntriesWithAuth,
  updateCmsEntryWithAuth,
} from '#/lib/cms-entry.server'
import { createCmsTaxonomyService } from '#/lib/cms-taxonomy-service'
import { AuthorizationError } from '#/lib/permissions'
import { createRoleService } from '#/lib/role-service'
import { createTestAuthContext, extractCookieHeader } from '#/test/auth-sqlite'

async function signInAs(
  auth: ReturnType<typeof createTestAuthContext>['auth'],
  username: string,
  password: string,
) {
  const response = await auth.api.signInUsername({
    body: { username, password },
    asResponse: true,
  })
  return new Headers({
    cookie: extractCookieHeader(response.headers.get('set-cookie') ?? ''),
  })
}

describe('cmsEntryService', () => {
  it('creates, reads, lists, updates, deletes entries and sets authorId to null on user deletion', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin } = await roleService.ensureSystemRoles()
      const author = await createAuthUser({
        auth,
        db,
        username: 'cmsauthor',
        password: 'Password123!',
        name: 'CMS Author',
        roleId: admin.id,
      })

      const taxonomyService = createCmsTaxonomyService(db)
      const category = await taxonomyService.createCategory({
        name: 'Engineering',
      })
      const tagA = await taxonomyService.createTag({ name: 'TypeScript' })
      const tagB = await taxonomyService.createTag({ name: 'Cloudflare' })

      const service = createCmsEntryService(db)

      const createdFirst = await service.createEntry(
        {
          title: 'Hello World Post',
          content: '<p>Hello <strong>CMS</strong></p><script>alert(1)</script>',
          status: 'draft',
          categoryId: category.id,
          tagIds: [tagA.id, tagB.id],
        },
        { authorId: author.id },
      )

      expect(createdFirst.content).toBe('<p>Hello <strong>CMS</strong></p>')
      expect(createdFirst.category?.id).toBe(category.id)
      expect(createdFirst.tags.map((t) => t.id).sort()).toEqual(
        [tagA.id, tagB.id].sort(),
      )
      expect(createdFirst.author?.id).toBe(author.id)

      const createdSecond = await service.createEntry(
        {
          title: 'Second Entry',
          content: '<p>Second content</p>',
          status: 'published',
        },
        { authorId: author.id },
      )

      const filtered = await service.listEntries({
        status: 'published',
        search: 'Second',
      })
      expect(filtered.total).toBe(1)
      expect(filtered.items[0]?.id).toBe(createdSecond.id)

      const updated = await service.updateEntry({
        id: createdFirst.id,
        title: 'Hello World Post Updated',
        content: '<p>Updated body</p>',
        status: 'published',
        categoryId: null,
        tagIds: [tagB.id],
      })
      expect(updated.title).toBe('Hello World Post Updated')
      expect(updated.category).toBeNull()
      expect(updated.tags.map((t) => t.id)).toEqual([tagB.id])

      await db.delete(schema.user).where(eq(schema.user.id, author.id))
      const preserved = await service.getEntryById(createdFirst.id)
      expect(preserved.authorId).toBeNull()
      expect(preserved.author).toBeNull()

      const deleted = await service.deleteEntry({ id: createdSecond.id })
      expect(deleted).toEqual({ deleted: true, id: createdSecond.id })
    } finally {
      sqlite.close()
    }
  })

  it('enforces cms:read, cms:write, and cms:publish permissions in server handlers', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { admin, editor, user } = await roleService.ensureSystemRoles()

      await createAuthUser({
        auth,
        db,
        username: 'cmsadmin',
        password: 'Password123!',
        name: 'CMS Admin',
        roleId: admin.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'cmseditor',
        password: 'Password123!',
        name: 'CMS Editor',
        roleId: editor.id,
      })
      await createAuthUser({
        auth,
        db,
        username: 'plainuser',
        password: 'Password123!',
        name: 'Plain User',
        roleId: user.id,
      })

      const adminHeaders = await signInAs(auth, 'cmsadmin', 'Password123!')
      const editorHeaders = await signInAs(auth, 'cmseditor', 'Password123!')
      const plainHeaders = await signInAs(auth, 'plainuser', 'Password123!')

      await expect(
        listCmsEntriesWithAuth(plainHeaders, {}, { db, auth }),
      ).rejects.toBeInstanceOf(AuthorizationError)

      await expect(
        createCmsEntryWithAuth(
          editorHeaders,
          {
            title: 'Attempt Publish',
            content: '<p>Body</p>',
            status: 'published',
          },
          { db, auth },
        ),
      ).rejects.toBeInstanceOf(AuthorizationError)

      const draft = await createCmsEntryWithAuth(
        editorHeaders,
        {
          title: 'Editor Draft',
          content: '<p>Draft body</p>',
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
            title: 'Editor Draft',
            content: '<p>Draft body</p>',
            status: 'published',
          },
          { db, auth },
        ),
      ).rejects.toBeInstanceOf(AuthorizationError)

      const published = await updateCmsEntryWithAuth(
        adminHeaders,
        {
          id: draft.id,
          title: 'Editor Draft',
          content: '<p>Published body</p>',
          status: 'published',
        },
        { db, auth },
      )
      expect(published.status).toBe('published')

      await expect(
        updateCmsEntryWithAuth(
          editorHeaders,
          {
            id: draft.id,
            title: 'Editor Draft',
            content: '<p>Attempt unpublish</p>',
            status: 'draft',
          },
          { db, auth },
        ),
      ).rejects.toBeInstanceOf(AuthorizationError)

      await expect(
        deleteCmsEntryWithAuth(editorHeaders, { id: draft.id }, { db, auth }),
      ).rejects.toBeInstanceOf(AuthorizationError)

      const fetched = await getCmsEntryWithAuth(
        editorHeaders,
        { id: draft.id },
        { db, auth },
      )
      expect(fetched.id).toBe(draft.id)

      const removed = await deleteCmsEntryWithAuth(
        adminHeaders,
        { id: draft.id },
        { db, auth },
      )
      expect(removed).toEqual({ deleted: true, id: draft.id })
    } finally {
      sqlite.close()
    }
  })
})
