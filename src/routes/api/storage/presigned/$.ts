import { createFileRoute } from '@tanstack/react-router'

import {
  buildStoredObjectHeaders,
  decodeStorageKeyParam,
  getObject,
  getObjectUrl,
  uploadObject,
  verifyPresignedProxyRequest,
} from '#/lib/storage'
import type { ObjectVisibility } from '#/lib/storage'

const MAX_PROXY_PRESIGN_BYTES = 100 * 1024 * 1024

export const Route = createFileRoute('/api/storage/presigned/$')({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const key = decodeStorageKeyParam(params._splat)
        const url = new URL(request.url)
        const op = url.searchParams.get('op')
        if (op !== 'upload') {
          return Response.json(
            { error: 'Invalid presigned operation' },
            { status: 400 },
          )
        }

        const expectedContentType = url.searchParams.get('contentType')
        const rawVisibility = url.searchParams.get('visibility')
        const verification = await verifyPresignedProxyRequest({
          key,
          operation: 'upload',
          expires: url.searchParams.get('expires'),
          visibility: rawVisibility,
          contentType: expectedContentType,
          signature: url.searchParams.get('signature'),
          requestUrl: request.url,
        })
        if (!verification.valid) {
          return Response.json(
            { error: verification.reason || 'Forbidden' },
            { status: 403 },
          )
        }

        if (!request.body) {
          return Response.json({ error: 'Empty request body' }, { status: 400 })
        }

        const body = await request.arrayBuffer()
        if (body.byteLength === 0) {
          return Response.json({ error: 'Empty request body' }, { status: 400 })
        }
        if (body.byteLength > MAX_PROXY_PRESIGN_BYTES) {
          return Response.json(
            { error: 'File exceeds 100MB proxy limit' },
            { status: 413 },
          )
        }

        const visibility: ObjectVisibility =
          rawVisibility === 'private' ? 'private' : 'public'
        const contentType =
          expectedContentType ||
          request.headers.get('content-type') ||
          'application/octet-stream'

        const uploaded = await uploadObject(key, body, {
          contentType,
          customMetadata: { visibility },
        })

        return Response.json({
          ...uploaded,
          visibility,
          contentType,
          url: getObjectUrl(uploaded.key, visibility),
        })
      },
      GET: async ({ request, params }) => {
        const key = decodeStorageKeyParam(params._splat)
        const url = new URL(request.url)
        const op = url.searchParams.get('op')
        if (op !== 'download') {
          return Response.json(
            { error: 'Invalid presigned operation' },
            { status: 400 },
          )
        }

        const verification = await verifyPresignedProxyRequest({
          key,
          operation: 'download',
          expires: url.searchParams.get('expires'),
          visibility: url.searchParams.get('visibility'),
          contentType: url.searchParams.get('contentType'),
          signature: url.searchParams.get('signature'),
          requestUrl: request.url,
        })
        if (!verification.valid) {
          return Response.json(
            { error: verification.reason || 'Forbidden' },
            { status: 403 },
          )
        }

        const object = await getObject(key)
        if (!object) {
          return Response.json({ error: 'File not found' }, { status: 404 })
        }

        const headers = buildStoredObjectHeaders(object, {
          requestUrl: request.url,
          cacheControl: 'private, no-store',
        })

        return new Response(object.body, {
          status: 200,
          headers,
        })
      },
    },
  },
})
