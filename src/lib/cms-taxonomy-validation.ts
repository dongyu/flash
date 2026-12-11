import { z } from 'zod'

import { normalizeOptionalText } from '#/lib/cms-slug'

export const TAXONOMY_NAME_MAX_LENGTH = 100
export const TAXONOMY_DESCRIPTION_MAX_LENGTH = 500

export const normalizeOptionalTaxonomyText = normalizeOptionalText

export const taxonomyIdSchema = z.string().trim().min(1, 'ID 不能为空')

export const taxonomyNameSchema = z
  .string()
  .trim()
  .min(1, '请输入名称')
  .max(
    TAXONOMY_NAME_MAX_LENGTH,
    `名称长度不能超过 ${TAXONOMY_NAME_MAX_LENGTH} 个字符`,
  )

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
  description: taxonomyDescriptionSchema,
})

export const updateCategoryPayloadSchema = z.object({
  id: taxonomyIdSchema,
  name: taxonomyNameSchema,
  description: taxonomyDescriptionSchema,
})

export const deleteTaxonomyPayloadSchema = z.object({
  id: taxonomyIdSchema,
})

export const createTagPayloadSchema = z.object({
  name: taxonomyNameSchema,
})

export const updateTagPayloadSchema = z.object({
  id: taxonomyIdSchema,
  name: taxonomyNameSchema,
})

export const categoryFormSchema = z.object({
  name: taxonomyNameSchema,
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
})

export type CategoryFormValues = z.infer<typeof categoryFormSchema>
export type TagFormValues = z.infer<typeof tagFormSchema>
