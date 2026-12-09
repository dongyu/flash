import { createFileRoute } from '@tanstack/react-router'

import {
  buildObjectKey,
  getObjectUrl,
  isPrivateObject,
  resolveVisibility,
  uploadObject,
} from '#/lib/storage'
import type { ObjectVisibility } from '#/lib/storage'
import { requireSessionIfPrivate } from '#/lib/storage-auth'

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024

async function handleStoreUpload(input: {
  request: Request
  filename: string
  customKey?: string
  prefix?: string
  rawVisibility?: string | null
  contentType: string
  body: ArrayBuffer
}): Promise<Response> {
  if (input.body.byteLength === 0) {
    return Response.json({ error: 'Empty request body' }, { status: 400 })
  }
  if (input.body.byteLength > MAX_UPLOAD_BYTES) {
    return Response.json({ error: 'File exceeds 50MB limit' }, { status: 413 })
  }

  const visibility: ObjectVisibility = resolveVisibility(
    input.rawVisibility,
    input.customKey || input.prefix,
  )
  const key = buildObjectKey(input.filename, {
    customKey: input.customKey,
    prefix: input.prefix,
    visibility,
  })
  const isPrivate = visibility === 'private' || isPrivateObject(key)
  const authError = await requireSessionIfPrivate(input.request, isPrivate)
  if (authError) return authError

  const resolvedVisibility: ObjectVisibility = isPrivate ? 'private' : 'public'
  const uploaded = await uploadObject(key, input.body, {
    contentType: input.contentType,
    customMetadata: { visibility: resolvedVisibility },
  })

  return Response.json(
    {
      ...uploaded,
      visibility: resolvedVisibility,
      contentType: input.contentType,
      url: getObjectUrl(uploaded.key, resolvedVisibility),
    },
    { status: 201 },
  )
}

export const Route = createFileRoute('/api/upload')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const contentTypeHeader = request.headers.get('content-type') ?? ''

        if (contentTypeHeader.includes('multipart/form-data')) {
          const formData = await request.formData()
          const fileEntry = formData.get('file')

          if (!(fileEntry instanceof File)) {
            return Response.json(
              { error: 'Missing multipart "file" field' },
              { status: 400 },
            )
          }

          if (fileEntry.size > MAX_UPLOAD_BYTES) {
            return Response.json(
              { error: 'File exceeds 50MB limit' },
              { status: 413 },
            )
          }

          const customKeyEntry = formData.get('key')
          const prefixEntry = formData.get('prefix')
          const visibilityEntry = formData.get('visibility')

          return handleStoreUpload({
            request,
            filename: fileEntry.name,
            customKey:
              typeof customKeyEntry === 'string' ? customKeyEntry : undefined,
            prefix: typeof prefixEntry === 'string' ? prefixEntry : undefined,
            rawVisibility:
              typeof visibilityEntry === 'string' ? visibilityEntry : undefined,
            contentType: fileEntry.type || 'application/octet-stream',
            body: await fileEntry.arrayBuffer(),
          })
        }

        if (!request.body) {
          return Response.json({ error: 'Empty request body' }, { status: 400 })
        }

        const url = new URL(request.url)
        return handleStoreUpload({
          request,
          filename:
            url.searchParams.get('filename') ??
            request.headers.get('x-file-name') ??
            'upload.bin',
          customKey: url.searchParams.get('key') ?? undefined,
          prefix: url.searchParams.get('prefix') ?? undefined,
          rawVisibility: url.searchParams.get('visibility'),
          contentType: contentTypeHeader || 'application/octet-stream',
          body: await request.arrayBuffer(),
        })
      },
    },
  },
})
