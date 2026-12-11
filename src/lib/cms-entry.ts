import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'

import type {
  CmsEntryAuthorSummary,
  CmsEntryCategorySummary,
  CmsEntryCoverAssetSummary,
  CmsEntryRecord,
  CmsEntryTagSummary,
  CreateCmsEntryInput,
  DeleteCmsEntryInput,
  DeleteCmsEntryResult,
  GetCmsEntryInput,
  ListCmsEntriesQuery,
  ListCmsEntriesResult,
  UpdateCmsEntryInput,
} from '#/lib/cms-entry-service'
import {
  createCmsEntryPayloadSchema,
  deleteCmsEntryPayloadSchema,
  getCmsEntryPayloadSchema,
  listCmsEntriesPayloadSchema,
  updateCmsEntryPayloadSchema,
} from '#/lib/cms-entry-validation'

export type {
  CmsEntryAuthorSummary,
  CmsEntryCategorySummary,
  CmsEntryCoverAssetSummary,
  CmsEntryRecord,
  CmsEntryTagSummary,
  CreateCmsEntryInput,
  DeleteCmsEntryInput,
  DeleteCmsEntryResult,
  GetCmsEntryInput,
  ListCmsEntriesQuery,
  ListCmsEntriesResult,
  UpdateCmsEntryInput,
}

export const listCmsEntriesFn = createServerFn({ method: 'GET' })
  .validator((input: ListCmsEntriesQuery = {}): ListCmsEntriesQuery => {
    return listCmsEntriesPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<ListCmsEntriesResult> =>
    Sentry.startSpan({ name: 'cms.entries.list' }, async () => {
      const [{ getRequestHeaders }, { listCmsEntriesWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-entry.server'),
        ])
      return listCmsEntriesWithAuth(getRequestHeaders(), data)
    }),
  )

export const getCmsEntryFn = createServerFn({ method: 'GET' })
  .validator((input: GetCmsEntryInput): GetCmsEntryInput => {
    return getCmsEntryPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<CmsEntryRecord> =>
    Sentry.startSpan({ name: 'cms.entries.get' }, async () => {
      const [{ getRequestHeaders }, { getCmsEntryWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-entry.server'),
        ])
      return getCmsEntryWithAuth(getRequestHeaders(), data)
    }),
  )

export const createCmsEntryFn = createServerFn({ method: 'POST' })
  .validator((input: CreateCmsEntryInput): CreateCmsEntryInput => {
    return createCmsEntryPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<CmsEntryRecord> =>
    Sentry.startSpan({ name: 'cms.entries.create' }, async () => {
      const [{ getRequestHeaders }, { createCmsEntryWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-entry.server'),
        ])
      return createCmsEntryWithAuth(getRequestHeaders(), data)
    }),
  )

export const updateCmsEntryFn = createServerFn({ method: 'POST' })
  .validator((input: UpdateCmsEntryInput): UpdateCmsEntryInput => {
    return updateCmsEntryPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<CmsEntryRecord> =>
    Sentry.startSpan({ name: 'cms.entries.update' }, async () => {
      const [{ getRequestHeaders }, { updateCmsEntryWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-entry.server'),
        ])
      return updateCmsEntryWithAuth(getRequestHeaders(), data)
    }),
  )

export const deleteCmsEntryFn = createServerFn({ method: 'POST' })
  .validator((input: DeleteCmsEntryInput): DeleteCmsEntryInput => {
    return deleteCmsEntryPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<DeleteCmsEntryResult> =>
    Sentry.startSpan({ name: 'cms.entries.delete' }, async () => {
      const [{ getRequestHeaders }, { deleteCmsEntryWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-entry.server'),
        ])
      return deleteCmsEntryWithAuth(getRequestHeaders(), data)
    }),
  )
