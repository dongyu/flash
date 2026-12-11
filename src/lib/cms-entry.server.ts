import { db } from '#/db'
import type { AuthInstance } from '#/lib/auth-shared'
import { createCmsEntryService } from '#/lib/cms-entry-service'
import type {
  CmsEntryRecord,
  CreateCmsEntryInput,
  DeleteCmsEntryInput,
  DeleteCmsEntryResult,
  GetCmsEntryInput,
  ListCmsEntriesQuery,
  ListCmsEntriesResult,
  UpdateCmsEntryInput,
} from '#/lib/cms-entry-service'
import { PERMISSIONS, requirePermission } from '#/lib/permissions'
import type { AppDatabase } from '#/lib/role-service'
import { requireAuthorizedSession } from '#/lib/user-server-shared.server'

export interface CmsEntryServerDeps {
  db?: AppDatabase
  auth?: AuthInstance
}

function buildService(deps?: CmsEntryServerDeps) {
  return createCmsEntryService(deps?.db ?? db)
}

function normalizeTimestampForComparison(
  value: string | null | undefined,
): number | null {
  if (!value) {
    return null
  }
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? null : parsed
}

export async function listCmsEntriesWithAuth(
  headers: Headers,
  query: ListCmsEntriesQuery = {},
  deps?: CmsEntryServerDeps,
): Promise<ListCmsEntriesResult> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_READ, deps?.auth)
  return buildService(deps).listEntries(query)
}

export async function getCmsEntryWithAuth(
  headers: Headers,
  input: GetCmsEntryInput,
  deps?: CmsEntryServerDeps,
): Promise<CmsEntryRecord> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_READ, deps?.auth)
  return buildService(deps).getEntryById(input.id)
}

export async function createCmsEntryWithAuth(
  headers: Headers,
  input: CreateCmsEntryInput,
  deps?: CmsEntryServerDeps,
): Promise<CmsEntryRecord> {
  const session = await requireAuthorizedSession(
    headers,
    PERMISSIONS.CMS_WRITE,
    deps?.auth,
  )

  if (input.status === 'published' || input.status === 'archived') {
    requirePermission(session, PERMISSIONS.CMS_PUBLISH)
  }

  return buildService(deps).createEntry(input, {
    authorId: session.user.id,
  })
}

export async function updateCmsEntryWithAuth(
  headers: Headers,
  input: UpdateCmsEntryInput,
  deps?: CmsEntryServerDeps,
): Promise<CmsEntryRecord> {
  const session = await requireAuthorizedSession(
    headers,
    PERMISSIONS.CMS_WRITE,
    deps?.auth,
  )
  const service = buildService(deps)
  const existing = await service.getEntryById(input.id)
  const targetStatus = input.status ?? existing.status

  if (
    targetStatus === 'archived' ||
    ((existing.status === 'published' || existing.status === 'archived') &&
      targetStatus !== existing.status) ||
    (targetStatus === 'published' && existing.status !== 'published')
  ) {
    requirePermission(session, PERMISSIONS.CMS_PUBLISH)
  } else if (existing.status === 'published' && targetStatus === 'published') {
    const nextPublishedAt = normalizeTimestampForComparison(input.publishedAt)
    const currentPublishedAt = normalizeTimestampForComparison(
      existing.publishedAt,
    )
    if (
      input.publishedAt !== undefined &&
      nextPublishedAt !== currentPublishedAt
    ) {
      requirePermission(session, PERMISSIONS.CMS_PUBLISH)
    }
  }

  return service.updateEntry(input)
}

export async function deleteCmsEntryWithAuth(
  headers: Headers,
  input: DeleteCmsEntryInput,
  deps?: CmsEntryServerDeps,
): Promise<DeleteCmsEntryResult> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_PUBLISH, deps?.auth)
  return buildService(deps).deleteEntry(input)
}
