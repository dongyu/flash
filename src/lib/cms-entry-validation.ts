import { z } from 'zod'

import type { CmsEntryStatus, CmsEntryType } from '#/db/schema'

export const CMS_ENTRY_TYPES = ['post', 'page'] as const satisfies ReadonlyArray<CmsEntryType>
export const CMS_ENTRY_STATUSES = [
  'draft',
  'published',
  'archived',
] as const satisfies ReadonlyArray<CmsEntryStatus>

export const ENTRY_TITLE_MAX_LENGTH = 200
export const ENTRY_SLUG_MAX_LENGTH = 200
export const ENTRY_EXCERPT_MAX_LENGTH = 1000
export const ENTRY_META_TITLE_MAX_LENGTH = 200
export const ENTRY_META_DESCRIPTION_MAX_LENGTH = 500
export const ENTRY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const DEFAULT_CMS_ENTRIES_PAGE_SIZE = 20

export function normalizeOptionalEntryText(
  value: string | null | undefined,
): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

export function slugifyEntryTitle(title: string): string {
  const normalized = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, ENTRY_SLUG_MAX_LENGTH)
    .replace(/-+$/g, '')

  if (normalized.length > 0) {
    return normalized
  }

  return `entry-${fnv1aHash(title.trim())}`
}

export const entryIdSchema = z.string().trim().min(1, 'ID 不能为空')
export const entryTypeSchema = z.enum(CMS_ENTRY_TYPES)
export const entryStatusSchema = z.enum(CMS_ENTRY_STATUSES)

export const entryTitleSchema = z
  .string()
  .trim()
  .min(1, '请输入标题')
  .max(
    ENTRY_TITLE_MAX_LENGTH,
    `标题长度不能超过 ${ENTRY_TITLE_MAX_LENGTH} 个字符`,
  )

export const entrySlugSchema = z
  .string()
  .trim()
  .max(
    ENTRY_SLUG_MAX_LENGTH,
    `Slug 长度不能超过 ${ENTRY_SLUG_MAX_LENGTH} 个字符`,
  )
  .refine(
    (value) => value.length === 0 || ENTRY_SLUG_PATTERN.test(value),
    'Slug 只能包含小写字母、数字和连字符',
  )
  .nullable()
  .optional()

export const entryExcerptSchema = z
  .string()
  .trim()
  .max(
    ENTRY_EXCERPT_MAX_LENGTH,
    `摘要长度不能超过 ${ENTRY_EXCERPT_MAX_LENGTH} 个字符`,
  )
  .nullable()
  .optional()

export const entryMetaTitleSchema = z
  .string()
  .trim()
  .max(
    ENTRY_META_TITLE_MAX_LENGTH,
    `SEO 标题长度不能超过 ${ENTRY_META_TITLE_MAX_LENGTH} 个字符`,
  )
  .nullable()
  .optional()

export const entryMetaDescriptionSchema = z
  .string()
  .trim()
  .max(
    ENTRY_META_DESCRIPTION_MAX_LENGTH,
    `SEO 描述长度不能超过 ${ENTRY_META_DESCRIPTION_MAX_LENGTH} 个字符`,
  )
  .nullable()
  .optional()

export const entryPublishedAtSchema = z
  .string()
  .trim()
  .refine(
    (value) => value.length === 0 || !Number.isNaN(Date.parse(value)),
    '发布时间格式无效',
  )
  .nullable()
  .optional()

export const listCmsEntriesPayloadSchema = z.object({
  search: z.string().trim().optional(),
  type: entryTypeSchema.optional(),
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
  type: entryTypeSchema,
  title: entryTitleSchema,
  slug: entrySlugSchema,
  excerpt: entryExcerptSchema,
  content: z.string().default(''),
  status: entryStatusSchema.default('draft'),
  publishedAt: entryPublishedAtSchema,
  categoryId: z.string().trim().nullable().optional(),
  tagIds: z.array(z.string().trim().min(1)).optional(),
  coverAssetId: z.string().trim().nullable().optional(),
  metaTitle: entryMetaTitleSchema,
  metaDescription: entryMetaDescriptionSchema,
})

export const updateCmsEntryPayloadSchema = createCmsEntryPayloadSchema.extend({
  id: entryIdSchema,
})

export const cmsEntriesSearchSchema = z.object({
  search: z.string().optional(),
  type: entryTypeSchema.optional(),
  status: entryStatusSchema.optional(),
  categoryId: z.string().optional(),
  page: z.number().int().min(1).optional(),
})

export type CmsEntriesSearchParams = z.infer<typeof cmsEntriesSearchSchema>

export function parseCmsEntriesSearch(
  raw: Record<string, unknown>,
): CmsEntriesSearchParams {
  const rawSearch = typeof raw.search === 'string' ? raw.search.trim() : ''
  const rawType =
    raw.type === 'post' || raw.type === 'page' ? raw.type : undefined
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
    ...(rawType ? { type: rawType } : {}),
    ...(rawStatus ? { status: rawStatus } : {}),
    ...(rawCategoryId ? { categoryId: rawCategoryId } : {}),
    ...(page ? { page } : {}),
  }
}

export const cmsEntriesFilterFormSchema = z.object({
  search: z.string(),
  type: z.enum(['all', 'post', 'page']),
  status: z.enum(['all', 'draft', 'published', 'archived']),
  categoryId: z.string(),
})

export type CmsEntriesFilterFormValues = z.infer<
  typeof cmsEntriesFilterFormSchema
>

export const cmsEntryFormSchema = z.object({
  type: entryTypeSchema,
  title: entryTitleSchema,
  slug: z
    .string()
    .trim()
    .max(
      ENTRY_SLUG_MAX_LENGTH,
      `Slug 长度不能超过 ${ENTRY_SLUG_MAX_LENGTH} 个字符`,
    )
    .refine(
      (value) => value.length === 0 || ENTRY_SLUG_PATTERN.test(value),
      'Slug 只能包含小写字母、数字和连字符',
    ),
  excerpt: z
    .string()
    .trim()
    .max(
      ENTRY_EXCERPT_MAX_LENGTH,
      `摘要长度不能超过 ${ENTRY_EXCERPT_MAX_LENGTH} 个字符`,
    ),
  content: z.string(),
  status: entryStatusSchema,
  publishedAt: z
    .string()
    .trim()
    .refine(
      (value) => value.length === 0 || !Number.isNaN(Date.parse(value)),
      '发布时间格式无效',
    ),
  categoryId: z.string(),
  tagIds: z.array(z.string()),
  coverAssetId: z.string().nullable(),
  metaTitle: z
    .string()
    .trim()
    .max(
      ENTRY_META_TITLE_MAX_LENGTH,
      `SEO 标题长度不能超过 ${ENTRY_META_TITLE_MAX_LENGTH} 个字符`,
    ),
  metaDescription: z
    .string()
    .trim()
    .max(
      ENTRY_META_DESCRIPTION_MAX_LENGTH,
      `SEO 描述长度不能超过 ${ENTRY_META_DESCRIPTION_MAX_LENGTH} 个字符`,
    ),
})

export type CmsEntryFormValues = z.infer<typeof cmsEntryFormSchema>
