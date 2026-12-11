import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'

import type { CmsEntryType } from '#/db/schema'
import type { CmsEntryRecord, ListCmsEntriesResult } from '#/lib/cms-entry-service'
import type {
  CmsPublicCategoryRecord,
  CmsPublicTagRecord,
  ListPublicPostsQuery,
  PublicEntryLookupResult,
} from '#/lib/cms-public-service'
import {
  getPublicEntryPayloadSchema,
  publicPostsQuerySchema,
} from '#/lib/cms-public-validation'

export type {
  CmsPublicCategoryRecord,
  CmsPublicTagRecord,
  ListPublicPostsQuery,
  PublicEntryLookupResult,
}

export interface GetPublicEntryInput {
  type: CmsEntryType
  slug: string
  preview?: boolean
}

export const listPublicPostsFn = createServerFn({ method: 'GET' })
  .validator((input: ListPublicPostsQuery = {}): ListPublicPostsQuery => {
    return publicPostsQuerySchema.parse(input)
  })
  .handler(async ({ data }): Promise<ListCmsEntriesResult> =>
    Sentry.startSpan({ name: 'cms.public.posts.list' }, async () => {
      const { listPublicPostsServer } = await import('#/lib/cms-public.server')
      return listPublicPostsServer(data)
    }),
  )

export const listPublicCategoriesFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Array<CmsPublicCategoryRecord>> =>
    Sentry.startSpan({ name: 'cms.public.categories.list' }, async () => {
      const { listPublicCategoriesServer } = await import(
        '#/lib/cms-public.server'
      )
      return listPublicCategoriesServer()
    }),
)

export const listPublicTagsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Array<CmsPublicTagRecord>> =>
    Sentry.startSpan({ name: 'cms.public.tags.list' }, async () => {
      const { listPublicTagsServer } = await import('#/lib/cms-public.server')
      return listPublicTagsServer()
    }),
)

export const getPublicEntryFn = createServerFn({ method: 'GET' })
  .validator((input: GetPublicEntryInput): GetPublicEntryInput => {
    return getPublicEntryPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<PublicEntryLookupResult | null> =>
    Sentry.startSpan({ name: 'cms.public.entry.get' }, async () => {
      const [{ getRequestHeaders }, { getPublicEntryWithPreview }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/cms-public.server'),
        ])
      return getPublicEntryWithPreview(getRequestHeaders(), data)
    }),
  )

export type PublicPostListItem = CmsEntryRecord
