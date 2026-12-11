import { db } from '#/db'
import type { ListCmsEntriesResult } from '#/lib/cms-entry-service'
import { createCmsPublicService } from '#/lib/cms-public-service'
import type {
  CmsPublicCategoryRecord,
  CmsPublicTagRecord,
  ListPublicPostsQuery,
  PublicEntryLookupResult,
} from '#/lib/cms-public-service'
import type { AppDatabase } from '#/lib/role-service'

export interface CmsPublicServerDeps {
  db?: AppDatabase
}

function buildService(deps?: CmsPublicServerDeps) {
  return createCmsPublicService(deps?.db ?? db)
}

export async function listPublicPostsServer(
  query: ListPublicPostsQuery = {},
  deps?: CmsPublicServerDeps,
): Promise<ListCmsEntriesResult> {
  return buildService(deps).listPublicPosts(query)
}

export async function listPublicCategoriesServer(
  deps?: CmsPublicServerDeps,
): Promise<Array<CmsPublicCategoryRecord>> {
  return buildService(deps).listPublicCategories()
}

export async function listPublicTagsServer(
  deps?: CmsPublicServerDeps,
): Promise<Array<CmsPublicTagRecord>> {
  return buildService(deps).listPublicTags()
}

export async function getPublicEntryServer(
  input: { id: string },
  deps?: CmsPublicServerDeps,
): Promise<PublicEntryLookupResult | null> {
  const entry = await buildService(deps).getPublicEntryById({ id: input.id })
  if (!entry) {
    return null
  }
  return { entry, isPreview: false }
}
