import { createFileRoute } from '@tanstack/react-router'

import { CmsMediaError } from '#/lib/cms-media-service'
import { uploadMediaAssetWithAuth } from '#/lib/cms-media.server'
import { CMS_MEDIA_MAX_BYTES } from '#/lib/cms-media-validation'
import { AuthorizationError } from '#/lib/permissions'

export const Route = createFileRoute('/api/cms/media')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const contentTypeHeader = request.headers.get('content-type') ?? ''
        if (!contentTypeHeader.includes('multipart/form-data')) {
          return Response.json(
            { error: '请求格式必须为 multipart/form-data' },
            { status: 400 },
          )
        }

        const formData = await request.formData()
        const fileEntry = formData.get('file')
        if (!(fileEntry instanceof File)) {
          return Response.json(
            { error: '缺少上传文件字段 "file"' },
            { status: 400 },
          )
        }

        if (fileEntry.size > CMS_MEDIA_MAX_BYTES) {
          return Response.json(
            { error: '文件大小不能超过 50MB' },
            { status: 413 },
          )
        }

        const altEntry = formData.get('alt')
        const alt = typeof altEntry === 'string' ? altEntry : undefined

        try {
          const asset = await uploadMediaAssetWithAuth(request.headers, {
            filename: fileEntry.name,
            mimeType: fileEntry.type || 'application/octet-stream',
            size: fileEntry.size,
            body: await fileEntry.arrayBuffer(),
            alt,
          })
          return Response.json(asset, { status: 201 })
        } catch (error) {
          if (error instanceof AuthorizationError) {
            return Response.json(
              { error: error.message },
              { status: error.status },
            )
          }
          if (error instanceof CmsMediaError) {
            return Response.json(
              { error: error.message },
              { status: error.status },
            )
          }
          return Response.json(
            { error: '媒体上传失败，请稍后重试' },
            { status: 500 },
          )
        }
      },
    },
  },
})
