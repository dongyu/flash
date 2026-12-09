import { createFileRoute } from '@tanstack/react-router'

import {
  buildStoredObjectHeaders,
  cacheFileResponse,
  decodeStorageKeyParam,
  deleteObject,
  getCachedFileResponse,
  getObject,
  getObjectMeta,
  invalidateCachedFile,
  isPrivateObject,
} from '#/lib/storage'
import { requireSessionIfPrivate } from '#/lib/storage-auth'

export const Route = createFileRoute('/api/files/$')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const key = decodeStorageKeyParam(params._splat)
        if (!key) {
          return Response.json({ error: 'Missing file key' }, { status: 400 })
        }

        const keyLooksPrivate = isPrivateObject(key)
        const preAuthError = await requireSessionIfPrivate(
          request,
          keyLooksPrivate,
        )
        if (preAuthError) return preAuthError

        if (!keyLooksPrivate) {
          const cached = await getCachedFileResponse(request)
          if (cached) return cached
        }

        const object = await getObject(key)
        if (!object) {
          return Response.json({ error: 'File not found' }, { status: 404 })
        }

        const isPrivate = isPrivateObject(object.key, object.customMetadata)
        const authError = await requireSessionIfPrivate(request, isPrivate)
        if (authError) return authError

        const headers = buildStoredObjectHeaders(object, {
          requestUrl: request.url,
          cacheControl: isPrivate
            ? 'private, no-store'
            : 'public, max-age=31536000, immutable',
          cacheStatus: isPrivate ? 'BYPASS' : 'MISS',
        })

        const response = new Response(object.body, {
          status: 200,
          headers,
        })

        if (!isPrivate) {
          cacheFileResponse(request, response)
        }

        return response
      },
      DELETE: async ({ request, params }) => {
        const key = decodeStorageKeyParam(params._splat)
        if (!key) {
          return Response.json({ error: 'Missing file key' }, { status: 400 })
        }

        const meta = await getObjectMeta(key)
        const isPrivate = isPrivateObject(key, meta?.customMetadata)
        const authError = await requireSessionIfPrivate(request, isPrivate)
        if (authError) return authError

        await deleteObject(key)
        await invalidateCachedFile(request.url)
        return Response.json({ ok: true, key })
      },
    },
  },
})
