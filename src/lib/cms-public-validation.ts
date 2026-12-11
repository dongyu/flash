import { z } from 'zod'

import { entryTypeSchema } from '#/lib/cms-entry-validation'

export const DEFAULT_PUBLIC_POSTS_PAGE_SIZE = 10
export const MAX_PUBLIC_POSTS_PAGE_SIZE = 50

export const publicPostsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(200).optional(),
  tag: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PUBLIC_POSTS_PAGE_SIZE)
    .default(DEFAULT_PUBLIC_POSTS_PAGE_SIZE),
})

export const publicPostsSearchSchema = z.object({
  search: z.string().trim().max(100).optional().catch(undefined),
  category: z.string().trim().max(200).optional().catch(undefined),
  tag: z.string().trim().max(200).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
})

export type PublicPostsSearchParams = z.infer<typeof publicPostsSearchSchema>

export function parsePublicPostsSearch(
  raw: Record<string, unknown>,
): PublicPostsSearchParams {
  const parsed = publicPostsSearchSchema.safeParse(raw)
  if (!parsed.success) {
    return {}
  }

  const data = parsed.data
  return {
    ...(data.search ? { search: data.search } : {}),
    ...(data.category ? { category: data.category } : {}),
    ...(data.tag ? { tag: data.tag } : {}),
    ...(data.page && data.page > 1 ? { page: data.page } : {}),
  }
}

export const publicPostsFilterFormSchema = z.object({
  search: z.string().max(100),
  category: z.string(),
  tag: z.string(),
})

export type PublicPostsFilterFormValues = z.infer<
  typeof publicPostsFilterFormSchema
>

export const publicEntryPreviewSearchSchema = z.object({
  preview: z
    .union([z.boolean(), z.enum(['true', '1', 'false', '0'])])
    .optional()
    .transform((value) => value === true || value === 'true' || value === '1')
    .catch(false),
})

export type PublicEntryPreviewSearchParams = {
  preview?: boolean
}

export function parsePublicEntryPreviewSearch(
  raw: Record<string, unknown>,
): PublicEntryPreviewSearchParams {
  const parsed = publicEntryPreviewSearchSchema.safeParse(raw)
  if (!parsed.success || !parsed.data.preview) {
    return {}
  }
  return { preview: true }
}

export const getPublicEntryPayloadSchema = z.object({
  type: entryTypeSchema,
  slug: z.string().trim().min(1, 'Slug 不能为空').max(200),
  preview: z.boolean().optional(),
})
