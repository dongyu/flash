import { z } from 'zod'

export const CMS_MEDIA_MAX_BYTES = 50 * 1024 * 1024

export const CMS_MEDIA_TYPE_FILTERS = ['all', 'image', 'pdf', 'video'] as const
export type MediaTypeFilter = (typeof CMS_MEDIA_TYPE_FILTERS)[number]

export const CMS_MEDIA_ACCEPT_ATTRIBUTE = 'image/*,application/pdf,video/mp4'

export function isAcceptedMediaMimeType(mimeType: string): boolean {
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? ''
  return (
    normalized.startsWith('image/') ||
    normalized === 'application/pdf' ||
    normalized === 'video/mp4'
  )
}

export function normalizeMediaMimeType(mimeType: string): string {
  return mimeType.split(';')[0]?.trim().toLowerCase() || 'application/octet-stream'
}

export function validateMediaFile(file: {
  name: string
  type: string
  size: number
}): { valid: true } | { valid: false; error: string } {
  if (!file.name.trim()) {
    return { valid: false, error: '文件名不能为空' }
  }
  if (file.size <= 0) {
    return { valid: false, error: '文件内容不能为空' }
  }
  if (file.size > CMS_MEDIA_MAX_BYTES) {
    return { valid: false, error: '文件大小不能超过 50MB' }
  }
  if (!isAcceptedMediaMimeType(file.type)) {
    return {
      valid: false,
      error: '仅支持图片（image/*）、PDF（application/pdf）和 MP4 视频（video/mp4）',
    }
  }
  return { valid: true }
}

export const mediaSearchSchema = z.object({
  search: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  type: z
    .enum(CMS_MEDIA_TYPE_FILTERS)
    .optional()
    .transform((value) => (value && value !== 'all' ? value : undefined)),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .optional()
    .transform((value) => (value && value > 1 ? value : undefined)),
})

export type MediaSearchParams = {
  search?: string
  type?: Exclude<MediaTypeFilter, 'all'>
  page?: number
}

export function parseMediaSearch(
  rawSearch: Record<string, unknown>,
): MediaSearchParams {
  const parsed = mediaSearchSchema.safeParse(rawSearch)
  if (!parsed.success) {
    return {}
  }
  return parsed.data
}

export const mediaFilterFormSchema = z.object({
  search: z.string(),
  type: z.enum(CMS_MEDIA_TYPE_FILTERS),
})

export type MediaFilterFormValues = z.infer<typeof mediaFilterFormSchema>

export const deleteMediaAssetSchema = z.object({
  id: z.string().trim().min(1, '媒体资源 ID 不能为空'),
})

export type DeleteMediaAssetInput = z.infer<typeof deleteMediaAssetSchema>
