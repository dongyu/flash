import { db } from '#/db'
import type { CmsEntryType } from '#/db/schema'
import { auth } from '#/lib/auth'
import { toServerSession } from '#/lib/auth-session'
import { getSessionFromHeaders } from '#/lib/auth-session.server'
import type { AuthInstance } from '#/lib/auth-shared'
import type { ListCmsEntriesResult } from '#/lib/cms-entry-service'
import {
  createCmsPublicService,
  isCmsEntryPubliclyVisible,
} from '#/lib/cms-public-service'
import type {
  CmsPublicCategoryRecord,
  CmsPublicTagRecord,
  ListPublicPostsQuery,
  PublicEntryLookupResult,
} from '#/lib/cms-public-service'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'
import type { AppDatabase } from '#/lib/role-service'

export interface CmsPublicServerDeps {
  db?: AppDatabase
  auth?: AuthInstance
  now?: Date
}

function buildService(deps?: CmsPublicServerDeps) {
  return createCmsPublicService(deps?.db ?? db)
}

export async function listPublicPostsServer(
  query: ListPublicPostsQuery = {},
  deps?: CmsPublicServerDeps,
): Promise<ListCmsEntriesResult> {
  return buildService(deps).listPublicPosts(query, deps?.now)
}

export async function listPublicCategoriesServer(
  deps?: CmsPublicServerDeps,
): Promise<Array<CmsPublicCategoryRecord>> {
  return buildService(deps).listPublicCategories(deps?.now)
}

export async function listPublicTagsServer(
  deps?: CmsPublicServerDeps,
): Promise<Array<CmsPublicTagRecord>> {
  return buildService(deps).listPublicTags(deps?.now)
}

export async function getPublicEntryWithPreview(
  headers: Headers,
  input: {
    type: CmsEntryType
    slug: string
    preview?: boolean
  },
  deps?: CmsPublicServerDeps,
): Promise<PublicEntryLookupResult | null> {
  const now = deps?.now ?? new Date()
  let canPreviewUnpublished = false

  if (input.preview) {
    const rawSession = await getSessionFromHeaders(headers, deps?.auth ?? auth)
    const session = toServerSession(rawSession)
    canPreviewUnpublished = hasPermission(session, PERMISSIONS.CMS_READ)
  }

  const entry = await buildService(deps).getPublicEntryBySlug({
    type: input.type,
    slug: input.slug,
    includeUnpublished: canPreviewUnpublished,
    now,
  })

  if (!entry) {
    return null
  }

  const isPreview =
    Boolean(input.preview && canPreviewUnpublished) &&
    !isCmsEntryPubliclyVisible(entry, now)

  return { entry, isPreview }
}
