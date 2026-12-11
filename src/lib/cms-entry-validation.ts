import { z } from 'zod'

import type { CmsEntryStatus } from '#/db/schema'
import { normalizeOptionalText } from '#/lib/cms-slug'

export const CMS_ENTRY_STATUSES = [
  'draft',
  'published',
  'archived',
] as const satisfies ReadonlyArray<CmsEntryStatus>

export const ENTRY_TITLE_MAX_LENGTH = 200
export const DEFAULT_CMS_ENTRIES_PAGE_SIZE = 20

export const normalizeOptionalEntryText = normalizeOptionalText

export const entryIdSchema = z.string().trim().min(1, 'ID 不能为空')
export const entryStatusSchema = z.enum(CMS_ENTRY_STATUSES)

export const entryTitleSchema = z
  .string()
  .trim()
  .min(1, '请输入标题')
  .max(
    ENTRY_TITLE_MAX_LENGTH,
    `标题长度不能超过 ${ENTRY_TITLE_MAX_LENGTH} 个字符`,
  )

export const listCmsEntriesPayloadSchema = z.object({
  search: z.string().trim().optional(),
  status: entryStatusSchema.optional(),
  categoryId: z.string().trim().optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
})

export const getCmsEntryPayloadSchema = z.object({
  id: entryIdSchema,
})

export const deleteCmsEntryPayloadSchema = z.object({
  id: entryIdSchema,
})

export const createCmsEntryPayloadSchema = z.object({
  title: entryTitleSchema,
  content: z.string().default(''),
  status: entryStatusSchema.default('draft'),
  categoryId: z.string().trim().nullable().optional(),
  tagIds: z.array(z.string().trim().min(1)).optional(),
})

export const updateCmsEntryPayloadSchema = createCmsEntryPayloadSchema.extend({
  id: entryIdSchema,
})

export const cmsEntriesSearchSchema = z.object({
  search: z.string().optional(),
  status: entryStatusSchema.optional(),
  categoryId: z.string().optional(),
  page: z.number().int().min(1).optional(),
})

export type CmsEntriesSearchParams = z.infer<typeof cmsEntriesSearchSchema>

export function parseCmsEntriesSearch(
  raw: Record<string, unknown>,
): CmsEntriesSearchParams {
  const rawSearch = typeof raw.search === 'string' ? raw.search.trim() : ''
  const rawStatus =
    raw.status === 'draft' ||
    raw.status === 'published' ||
    raw.status === 'archived'
      ? raw.status
      : undefined
  const rawCategoryId =
    typeof raw.categoryId === 'string' ? raw.categoryId.trim() : ''
  const parsedPage =
    typeof raw.page === 'number'
      ? raw.page
      : typeof raw.page === 'string' && raw.page.trim().length > 0
        ? Number(raw.page)
        : 1
  const page =
    Number.isInteger(parsedPage) && parsedPage > 1 ? parsedPage : undefined

  return {
    ...(rawSearch ? { search: rawSearch } : {}),
    ...(rawStatus ? { status: rawStatus } : {}),
    ...(rawCategoryId ? { categoryId: rawCategoryId } : {}),
    ...(page ? { page } : {}),
  }
}

export const cmsEntriesFilterFormSchema = z.object({
  search: z.string(),
  status: z.enum(['all', 'draft', 'published', 'archived']),
  categoryId: z.string(),
})

export type CmsEntriesFilterFormValues = z.infer<
  typeof cmsEntriesFilterFormSchema
>

export const cmsEntryFormSchema = z.object({
  title: entryTitleSchema,
  content: z.string(),
  status: entryStatusSchema,
  categoryId: z.string(),
  tagIds: z.array(z.string()),
})

export type CmsEntryFormValues = z.infer<typeof cmsEntryFormSchema>
