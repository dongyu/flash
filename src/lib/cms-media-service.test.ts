// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { createCmsMediaService, CmsMediaError } from '#/lib/cms-media-service'
import { CMS_MEDIA_MAX_BYTES } from '#/lib/cms-media-validation'
import { createTestAuthContext } from '#/test/auth-sqlite'
import type { UploadBody } from '#/lib/storage-shared'

function createMockUploadStorage() {
  return vi.fn(async (key: string, body: UploadBody) => ({
    key,
    size:
      body instanceof ArrayBuffer || ArrayBuffer.isView(body)
        ? body.byteLength
        : 0,
    etag: '"etag-1"',
  }))
}

describe('cms-media-service', () => {
  it('uploads image/*, application/pdf, and video/mp4 with default public visibility and records metadata', async () => {
    const { sqlite, db } = createTestAuthContext()
    try {
      const uploadStorageObject = createMockUploadStorage()
      const service = createCmsMediaService(db, {
        uploadStorageObject,
        getStorageObjectUrl: (key) => `/api/files/${key}`,
      })

      const imageBytes = new TextEncoder().encode('png-bytes').buffer
      const imageAsset = await service.uploadMediaAsset({
        filename: 'cover photo.png',
        mimeType: 'image/png',
        size: imageBytes.byteLength,
        body: imageBytes,
        alt: 'Hero cover',
      })

      expect(imageAsset.id).toBeTruthy()
      expect(imageAsset.filename).toBe('cover photo.png')
      expect(imageAsset.mimeType).toBe('image/png')
      expect(imageAsset.size).toBe(imageBytes.byteLength)
      expect(imageAsset.alt).toBe('Hero cover')
      expect(imageAsset.storageKey).toMatch(/^cms\/\d+-[a-f0-9-]+-cover_photo\.png$/)
      expect(imageAsset.url).toBe(`/api/files/${imageAsset.storageKey}`)
      expect(uploadStorageObject).toHaveBeenCalledWith(
        imageAsset.storageKey,
        imageBytes,
        {
          contentType: 'image/png',
          customMetadata: { visibility: 'public' },
        },
      )

      const pdfBytes = new TextEncoder().encode('%PDF-1.4').buffer
      const pdfAsset = await service.uploadMediaAsset({
        filename: 'guide.pdf',
        mimeType: 'application/pdf',
        size: pdfBytes.byteLength,
        body: pdfBytes,
      })
      expect(pdfAsset.mimeType).toBe('application/pdf')

      const videoBytes = new TextEncoder().encode('mp4-data').buffer
      const videoAsset = await service.uploadMediaAsset({
        filename: 'demo.mp4',
        mimeType: 'video/mp4',
        size: videoBytes.byteLength,
        body: videoBytes,
      })
      expect(videoAsset.mimeType).toBe('video/mp4')
    } finally {
      sqlite.close()
    }
  })

  it('rejects unsupported mime types, empty files, and files exceeding 50MB', async () => {
    const { sqlite, db } = createTestAuthContext()
    try {
      const uploadStorageObject = vi.fn()
      const service = createCmsMediaService(db, {
        uploadStorageObject,
      })

      await expect(
        service.uploadMediaAsset({
          filename: 'notes.txt',
          mimeType: 'text/plain',
          size: 10,
          body: new TextEncoder().encode('hello').buffer,
        }),
      ).rejects.toThrow(CmsMediaError)

      await expect(
        service.uploadMediaAsset({
          filename: 'empty.png',
          mimeType: 'image/png',
          size: 0,
          body: new ArrayBuffer(0),
        }),
      ).rejects.toThrow(CmsMediaError)

      await expect(
        service.uploadMediaAsset({
          filename: 'huge.mp4',
          mimeType: 'video/mp4',
          size: CMS_MEDIA_MAX_BYTES + 1,
          body: new ArrayBuffer(16),
        }),
      ).rejects.toThrow(CmsMediaError)

      expect(uploadStorageObject).not.toHaveBeenCalled()
    } finally {
      sqlite.close()
    }
  })

  it('lists media assets with search, type filter, and pagination', async () => {
    const { sqlite, db } = createTestAuthContext()
    try {
      const uploadStorageObject = createMockUploadStorage()
      const service = createCmsMediaService(db, { uploadStorageObject })
      const bytes = new TextEncoder().encode('data').buffer

      await service.uploadMediaAsset({
        filename: 'alpha-banner.png',
        mimeType: 'image/png',
        size: bytes.byteLength,
        body: bytes,
        alt: 'Homepage hero',
      })
      await service.uploadMediaAsset({
        filename: 'beta-manual.pdf',
        mimeType: 'application/pdf',
        size: bytes.byteLength,
        body: bytes,
        alt: 'User manual',
      })
      await service.uploadMediaAsset({
        filename: 'gamma-walkthrough.mp4',
        mimeType: 'video/mp4',
        size: bytes.byteLength,
        body: bytes,
      })

      const allResult = await service.listMediaAssets({ page: 1, pageSize: 2 })
      expect(allResult.total).toBe(3)
      expect(allResult.totalPages).toBe(2)
      expect(allResult.items).toHaveLength(2)

      const page2Result = await service.listMediaAssets({ page: 2, pageSize: 2 })
      expect(page2Result.items).toHaveLength(1)

      const searchByAlt = await service.listMediaAssets({ search: 'hero' })
      expect(searchByAlt.total).toBe(1)
      expect(searchByAlt.items[0]?.filename).toBe('alpha-banner.png')

      const pdfOnly = await service.listMediaAssets({ type: 'pdf' })
      expect(pdfOnly.total).toBe(1)
      expect(pdfOnly.items[0]?.filename).toBe('beta-manual.pdf')

      const videoOnly = await service.listMediaAssets({ type: 'video' })
      expect(videoOnly.total).toBe(1)
      expect(videoOnly.items[0]?.filename).toBe('gamma-walkthrough.mp4')
    } finally {
      sqlite.close()
    }
  })

  it('blocks deleting media assets referenced as coverAssetId or embedded in entry content and reports reference count', async () => {
    const { sqlite, db } = createTestAuthContext()
    try {
      const { cmsEntry } = await import('#/db/schema')
      const uploadStorageObject = createMockUploadStorage()
      const deleteStorageObject = vi.fn(async () => {})
      const service = createCmsMediaService(db, {
        uploadStorageObject,
        deleteStorageObject,
      })
      const bytes = new TextEncoder().encode('img').buffer

      const coverAsset = await service.uploadMediaAsset({
        filename: 'cover.png',
        mimeType: 'image/png',
        size: bytes.byteLength,
        body: bytes,
      })
      const inlineAsset = await service.uploadMediaAsset({
        filename: 'inline.png',
        mimeType: 'image/png',
        size: bytes.byteLength,
        body: bytes,
      })
      const unusedAsset = await service.uploadMediaAsset({
        filename: 'unused.png',
        mimeType: 'image/png',
        size: bytes.byteLength,
        body: bytes,
      })

      await db.insert(cmsEntry).values([
        {
          id: 'entry-1',
          type: 'post',
          title: 'Post with cover',
          slug: 'post-with-cover',
          coverAssetId: coverAsset.id,
          content: 'No inline media here',
        },
        {
          id: 'entry-2',
          type: 'post',
          title: 'Post with inline URL',
          slug: 'post-with-inline-url',
          content: `![inline](${inlineAsset.url})`,
        },
        {
          id: 'entry-3',
          type: 'page',
          title: 'Page with storageKey',
          slug: 'page-with-storage-key',
          content: `Asset key: ${inlineAsset.storageKey}`,
        },
      ])

      await expect(service.deleteMediaAsset(coverAsset.id)).rejects.toMatchObject({
        code: 'CONFLICT',
        status: 409,
        referenceCount: 1,
      })
      await expect(service.deleteMediaAsset(coverAsset.id)).rejects.toThrow(
        /Post with cover/,
      )

      await expect(service.deleteMediaAsset(inlineAsset.id)).rejects.toMatchObject({
        code: 'CONFLICT',
        status: 409,
        referenceCount: 2,
      })
      await expect(service.deleteMediaAsset(inlineAsset.id)).rejects.toThrow(
        /Post with inline URL.*Page with storageKey/,
      )

      expect(deleteStorageObject).not.toHaveBeenCalled()

      const deleted = await service.deleteMediaAsset(unusedAsset.id)
      expect(deleted).toEqual({ deleted: true, id: unusedAsset.id })
      expect(deleteStorageObject).toHaveBeenCalledWith(unusedAsset.storageKey)
      expect(await service.getMediaAssetById(unusedAsset.id)).toBeNull()
    } finally {
      sqlite.close()
    }
  })

  it('enforces cms:media permission on server adapter handlers and records uploadedById', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const {
        deleteMediaAssetWithAuth,
        listMediaAssetsWithAuth,
        uploadMediaAssetWithAuth,
      } = await import('#/lib/cms-media.server')
      const { createAuthUser } = await import('#/lib/auth-users')
      const { createRoleService } = await import('#/lib/role-service')
      const { extractCookieHeader } = await import('#/test/auth-sqlite')
      const { AuthorizationError } = await import('#/lib/permissions')

      const { editor, user: userRole } = await createRoleService(db).ensureSystemRoles()

      const editorUser = await createAuthUser({
        auth,
        db,
        username: 'cmseditor',
        password: 'Password123!',
        name: 'Editor User',
        roleId: editor.id,
      })

      const editorSignIn = await auth.api.signInUsername({
        body: { username: 'cmseditor', password: 'Password123!' },
        asResponse: true,
      })
      const editorHeaders = new Headers({
        cookie: extractCookieHeader(editorSignIn.headers.get('set-cookie')),
      })

      await createAuthUser({
        auth,
        db,
        username: 'plainviewer',
        password: 'Password123!',
        name: 'Plain User',
        roleId: userRole.id,
      })
      const viewerSignIn = await auth.api.signInUsername({
        body: { username: 'plainviewer', password: 'Password123!' },
        asResponse: true,
      })
      const viewerHeaders = new Headers({
        cookie: extractCookieHeader(viewerSignIn.headers.get('set-cookie')),
      })

      const uploadStorageObject = createMockUploadStorage()
      const deleteStorageObject = vi.fn(async () => {})
      const deps = {
        db,
        auth,
        uploadStorageObject,
        deleteStorageObject,
      }

      await expect(
        listMediaAssetsWithAuth(new Headers(), {}, deps),
      ).rejects.toThrow(AuthorizationError)

      await expect(
        listMediaAssetsWithAuth(viewerHeaders, {}, deps),
      ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 })

      const bytes = new TextEncoder().encode('editor-img').buffer
      await expect(
        uploadMediaAssetWithAuth(
          viewerHeaders,
          {
            filename: 'blocked.png',
            mimeType: 'image/png',
            size: bytes.byteLength,
            body: bytes,
          },
          deps,
        ),
      ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 })

      const uploaded = await uploadMediaAssetWithAuth(
        editorHeaders,
        {
          filename: 'editor-pic.png',
          mimeType: 'image/png',
          size: bytes.byteLength,
          body: bytes,
        },
        deps,
      )
      expect(uploaded.uploadedById).toBe(editorUser.id)

      const listed = await listMediaAssetsWithAuth(editorHeaders, {}, deps)
      expect(listed.total).toBe(1)

      await expect(
        deleteMediaAssetWithAuth(viewerHeaders, { id: uploaded.id }, deps),
      ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 })

      const deleted = await deleteMediaAssetWithAuth(
        editorHeaders,
        { id: uploaded.id },
        deps,
      )
      expect(deleted).toEqual({ deleted: true, id: uploaded.id })
    } finally {
      sqlite.close()
    }
  })
})
