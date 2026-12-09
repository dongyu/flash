import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import {
  buildObjectKey,
  createPresignedUrl,
  getObjectMeta,
  isPrivateObject,
  normalizeStorageKey,
  resolveVisibility,
} from '#/lib/storage'
import type { ObjectVisibility } from '#/lib/storage'
import { requireSessionIfPrivate } from '#/lib/storage-auth'

const presignBodySchema = z.object({
  operation: z.enum(['upload', 'download']).default('upload'),
  key: z.string().optional(),
  filename: z.string().optional(),
  prefix: z.string().optional(),
  visibility: z.enum(['public', 'private']).optional(),
  contentType: z.string().optional(),
  expiresInSeconds: z.number().int().positive().max(604800).optional(),
})

export const Route = createFileRoute('/api/storage/presign')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let rawBody: unknown
        try {
          rawBody = await request.json()
        } catch {
          return Response.json(
            { error: 'Invalid JSON request body' },
            { status: 400 },
          )
        }

        const parsed = presignBodySchema.safeParse(rawBody)
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid presign parameters' },
            { status: 400 },
          )
        }

        const input = parsed.data

        if (input.operation === 'download') {
          const safeKey = input.key ? normalizeStorageKey(input.key) : ''
          if (!safeKey) {
            return Response.json(
              { error: 'Missing object key for download' },
              { status: 400 },
            )
          }

          const meta = await getObjectMeta(safeKey)
          if (!meta) {
            return Response.json({ error: 'File not found' }, { status: 404 })
          }

          const isPrivate = isPrivateObject(meta.key, meta.customMetadata)
          const authError = await requireSessionIfPrivate(request, isPrivate)
          if (authError) return authError

          const visibility: ObjectVisibility = isPrivate ? 'private' : 'public'
          const result = await createPresignedUrl({
            key: meta.key,
            operation: 'download',
            requestUrl: request.url,
            visibility,
            expiresInSeconds: input.expiresInSeconds,
          })

          return Response.json({ ...result, visibility })
        }

        const requestedVisibility = resolveVisibility(
          input.visibility,
          input.key || input.prefix,
        )
        const key = buildObjectKey(input.filename || 'upload.bin', {
          customKey: input.key,
          prefix: input.prefix,
          visibility: requestedVisibility,
        })
        const isPrivate =
          requestedVisibility === 'private' || isPrivateObject(key)
        const authError = await requireSessionIfPrivate(request, isPrivate)
        if (authError) return authError

        const visibility: ObjectVisibility = isPrivate ? 'private' : 'public'
        const result = await createPresignedUrl({
          key,
          operation: 'upload',
          requestUrl: request.url,
          visibility,
          contentType: input.contentType,
          expiresInSeconds: input.expiresInSeconds,
        })

        return Response.json({ ...result, visibility })
      },
    },
  },
})
