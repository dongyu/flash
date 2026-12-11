import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import type {
  DeleteMediaAssetResult,
  ListMediaAssetsQuery,
  ListMediaAssetsResult,
  MediaAssetItem,
} from '#/lib/cms-media-service'
import {
  CMS_MEDIA_TYPE_FILTERS,
  deleteMediaAssetSchema,
} from '#/lib/cms-media-validation'
import type { DeleteMediaAssetInput } from '#/lib/cms-media-validation'

export type {
  DeleteMediaAssetInput,
  DeleteMediaAssetResult,
  ListMediaAssetsQuery,
  ListMediaAssetsResult,
  MediaAssetItem,
}

const listMediaInputSchema = z.object({
  search: z.string().optional(),
  type: z.enum(CMS_MEDIA_TYPE_FILTERS).optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
})

export const listMediaAssetsFn = createServerFn({ method: 'GET' })
  .validator((input?: ListMediaAssetsQuery): ListMediaAssetsQuery => {
    return listMediaInputSchema.parse(input ?? {})
  })
  .handler(async ({ data }): Promise<ListMediaAssetsResult> =>
    Sentry.startSpan({ name: 'cms.media.list' }, async () => {
      const [{ getRequestHeaders }, { listMediaAssetsWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-media.server'),
        ])
      return listMediaAssetsWithAuth(getRequestHeaders(), data)
    }),
  )

export const deleteMediaAssetFn = createServerFn({ method: 'POST' })
  .validator((input: DeleteMediaAssetInput): DeleteMediaAssetInput => {
    return deleteMediaAssetSchema.parse(input)
  })
  .handler(async ({ data }): Promise<DeleteMediaAssetResult> =>
    Sentry.startSpan({ name: 'cms.media.delete' }, async () => {
      const [{ getRequestHeaders }, { deleteMediaAssetWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-media.server'),
        ])
      return deleteMediaAssetWithAuth(getRequestHeaders(), data)
    }),
  )

export async function uploadMediaFile(
  file: File,
  options?: { alt?: string },
): Promise<MediaAssetItem> {
  const formData = new FormData()
  formData.append('file', file)
  if (options?.alt?.trim()) {
    formData.append('alt', options.alt.trim())
  }

  const response = await fetch('/api/cms/media', {
    method: 'POST',
    body: formData,
  })

  const payload = (await response.json().catch(() => null)) as
    | (MediaAssetItem & { error?: undefined })
    | { error?: string }
    | null

  if (!response.ok || !payload || !('id' in payload)) {
    const errorMessage =
      payload && 'error' in payload && payload.error
        ? payload.error
        : '媒体上传失败，请稍后重试'
    throw new Error(errorMessage)
  }

  return payload
}
