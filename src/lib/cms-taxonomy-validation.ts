import { z } from 'zod'

export const TAXONOMY_NAME_MAX_LENGTH = 100
export const TAXONOMY_SLUG_MAX_LENGTH = 100
export const TAXONOMY_DESCRIPTION_MAX_LENGTH = 500
export const TAXONOMY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function normalizeOptionalTaxonomyText(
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

export function slugifyTaxonomyName(name: string): string {
  const normalized = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, TAXONOMY_SLUG_MAX_LENGTH)
    .replace(/-+$/g, '')

  if (normalized.length > 0) {
    return normalized
  }

  return `item-${fnv1aHash(name.trim())}`
}

export const taxonomyIdSchema = z.string().trim().min(1, 'ID 不能为空')

export const taxonomyNameSchema = z
  .string()
  .trim()
  .min(1, '请输入名称')
  .max(
    TAXONOMY_NAME_MAX_LENGTH,
    `名称长度不能超过 ${TAXONOMY_NAME_MAX_LENGTH} 个字符`,
  )

export const taxonomySlugSchema = z
  .string()
  .trim()
  .max(
    TAXONOMY_SLUG_MAX_LENGTH,
    `Slug 长度不能超过 ${TAXONOMY_SLUG_MAX_LENGTH} 个字符`,
  )
  .refine(
    (value) => value.length === 0 || TAXONOMY_SLUG_PATTERN.test(value),
    'Slug 只能包含小写字母、数字和连字符',
  )
  .nullable()
  .optional()

export const taxonomyDescriptionSchema = z
  .string()
  .trim()
  .max(
    TAXONOMY_DESCRIPTION_MAX_LENGTH,
    `描述长度不能超过 ${TAXONOMY_DESCRIPTION_MAX_LENGTH} 个字符`,
  )
  .nullable()
  .optional()

export const createCategoryPayloadSchema = z.object({
  name: taxonomyNameSchema,
  slug: taxonomySlugSchema,
  description: taxonomyDescriptionSchema,
})

export const updateCategoryPayloadSchema = z.object({
  id: taxonomyIdSchema,
  name: taxonomyNameSchema,
  slug: taxonomySlugSchema,
  description: taxonomyDescriptionSchema,
})

export const deleteTaxonomyPayloadSchema = z.object({
  id: taxonomyIdSchema,
})

export const createTagPayloadSchema = z.object({
  name: taxonomyNameSchema,
  slug: taxonomySlugSchema,
})

export const updateTagPayloadSchema = z.object({
  id: taxonomyIdSchema,
  name: taxonomyNameSchema,
  slug: taxonomySlugSchema,
})

export const categoryFormSchema = z.object({
  name: taxonomyNameSchema,
  slug: z
    .string()
    .trim()
    .max(
      TAXONOMY_SLUG_MAX_LENGTH,
      `Slug 长度不能超过 ${TAXONOMY_SLUG_MAX_LENGTH} 个字符`,
    )
    .refine(
      (value) => value.length === 0 || TAXONOMY_SLUG_PATTERN.test(value),
      'Slug 只能包含小写字母、数字和连字符',
    ),
  description: z
    .string()
    .trim()
    .max(
      TAXONOMY_DESCRIPTION_MAX_LENGTH,
      `描述长度不能超过 ${TAXONOMY_DESCRIPTION_MAX_LENGTH} 个字符`,
    ),
})

export const tagFormSchema = z.object({
  name: taxonomyNameSchema,
  slug: z
    .string()
    .trim()
    .max(
      TAXONOMY_SLUG_MAX_LENGTH,
      `Slug 长度不能超过 ${TAXONOMY_SLUG_MAX_LENGTH} 个字符`,
    )
    .refine(
      (value) => value.length === 0 || TAXONOMY_SLUG_PATTERN.test(value),
      'Slug 只能包含小写字母、数字和连字符',
    ),
})

export type CategoryFormValues = z.infer<typeof categoryFormSchema>
export type TagFormValues = z.infer<typeof tagFormSchema>
