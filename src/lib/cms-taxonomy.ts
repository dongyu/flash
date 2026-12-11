import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'

import type {
  CmsCategoryRecord,
  CmsTagRecord,
  CreateCategoryInput,
  CreateTagInput,
  DeleteTaxonomyInput,
  DeleteTaxonomyResult,
  UpdateCategoryInput,
  UpdateTagInput,
} from '#/lib/cms-taxonomy-service'
import {
  createCategoryPayloadSchema,
  createTagPayloadSchema,
  deleteTaxonomyPayloadSchema,
  updateCategoryPayloadSchema,
  updateTagPayloadSchema,
} from '#/lib/cms-taxonomy-validation'

export type {
  CmsCategoryRecord,
  CmsTagRecord,
  CreateCategoryInput,
  CreateTagInput,
  DeleteTaxonomyInput,
  DeleteTaxonomyResult,
  UpdateCategoryInput,
  UpdateTagInput,
}

export const listCategoriesFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Array<CmsCategoryRecord>> =>
    Sentry.startSpan({ name: 'cms.categories.list' }, async () => {
      const [{ getRequestHeaders }, { listCategoriesWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-taxonomy.server'),
        ])
      return listCategoriesWithAuth(getRequestHeaders())
    }),
)

export const createCategoryFn = createServerFn({ method: 'POST' })
  .validator((input: CreateCategoryInput): CreateCategoryInput => {
    return createCategoryPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<CmsCategoryRecord> =>
    Sentry.startSpan({ name: 'cms.categories.create' }, async () => {
      const [{ getRequestHeaders }, { createCategoryWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-taxonomy.server'),
        ])
      return createCategoryWithAuth(getRequestHeaders(), data)
    }),
  )

export const updateCategoryFn = createServerFn({ method: 'POST' })
  .validator((input: UpdateCategoryInput): UpdateCategoryInput => {
    return updateCategoryPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<CmsCategoryRecord> =>
    Sentry.startSpan({ name: 'cms.categories.update' }, async () => {
      const [{ getRequestHeaders }, { updateCategoryWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-taxonomy.server'),
        ])
      return updateCategoryWithAuth(getRequestHeaders(), data)
    }),
  )

export const deleteCategoryFn = createServerFn({ method: 'POST' })
  .validator((input: DeleteTaxonomyInput): DeleteTaxonomyInput => {
    return deleteTaxonomyPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<DeleteTaxonomyResult> =>
    Sentry.startSpan({ name: 'cms.categories.delete' }, async () => {
      const [{ getRequestHeaders }, { deleteCategoryWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-taxonomy.server'),
        ])
      return deleteCategoryWithAuth(getRequestHeaders(), data)
    }),
  )

export const listTagsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Array<CmsTagRecord>> =>
    Sentry.startSpan({ name: 'cms.tags.list' }, async () => {
      const [{ getRequestHeaders }, { listTagsWithAuth }] = await Promise.all([
        import('@tanstack/react-start/server'),
        import('#/lib/cms-taxonomy.server'),
      ])
      return listTagsWithAuth(getRequestHeaders())
    }),
)

export const createTagFn = createServerFn({ method: 'POST' })
  .validator((input: CreateTagInput): CreateTagInput => {
    return createTagPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<CmsTagRecord> =>
    Sentry.startSpan({ name: 'cms.tags.create' }, async () => {
      const [{ getRequestHeaders }, { createTagWithAuth }] = await Promise.all([
        import('@tanstack/react-start/server'),
        import('#/lib/cms-taxonomy.server'),
      ])
      return createTagWithAuth(getRequestHeaders(), data)
    }),
  )

export const updateTagFn = createServerFn({ method: 'POST' })
  .validator((input: UpdateTagInput): UpdateTagInput => {
    return updateTagPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<CmsTagRecord> =>
    Sentry.startSpan({ name: 'cms.tags.update' }, async () => {
      const [{ getRequestHeaders }, { updateTagWithAuth }] = await Promise.all([
        import('@tanstack/react-start/server'),
        import('#/lib/cms-taxonomy.server'),
      ])
      return updateTagWithAuth(getRequestHeaders(), data)
    }),
  )

export const deleteTagFn = createServerFn({ method: 'POST' })
  .validator((input: DeleteTaxonomyInput): DeleteTaxonomyInput => {
    return deleteTaxonomyPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<DeleteTaxonomyResult> =>
    Sentry.startSpan({ name: 'cms.tags.delete' }, async () => {
      const [{ getRequestHeaders }, { deleteTagWithAuth }] = await Promise.all([
        import('@tanstack/react-start/server'),
        import('#/lib/cms-taxonomy.server'),
      ])
      return deleteTagWithAuth(getRequestHeaders(), data)
    }),
  )
