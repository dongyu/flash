import { z } from 'zod'

import { normalizeOptionalText, slugifyText } from '#/lib/cms-slug'

export const TAXONOMY_NAME_MAX_LENGTH = 100
export const TAXONOMY_SLUG_MAX_LENGTH = 100
export const TAXONOMY_DESCRIPTION_MAX_LENGTH = 500
export const TAXONOMY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const normalizeOptionalTaxonomyText = normalizeOptionalText

export function slugifyTaxonomyName(name: string): string {
  return slugifyText(name, {
    maxLength: TAXONOMY_SLUG_MAX_LENGTH,
    fallbackPrefix: 'item',
  })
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
