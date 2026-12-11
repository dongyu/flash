import { db } from '#/db'
import type { AuthInstance } from '#/lib/auth-shared'
import { createCmsTaxonomyService } from '#/lib/cms-taxonomy-service'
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
import { PERMISSIONS } from '#/lib/permissions'
import type { AppDatabase } from '#/lib/role-service'
import { requireAuthorizedSession } from '#/lib/user-server-shared.server'

export interface CmsTaxonomyServerDeps {
  db?: AppDatabase
  auth?: AuthInstance
}

function buildService(deps?: CmsTaxonomyServerDeps) {
  return createCmsTaxonomyService(deps?.db ?? db)
}

export async function listCategoriesWithAuth(
  headers: Headers,
  deps?: CmsTaxonomyServerDeps,
): Promise<Array<CmsCategoryRecord>> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_READ, deps?.auth)
  return buildService(deps).listCategories()
}

export async function createCategoryWithAuth(
  headers: Headers,
  input: CreateCategoryInput,
  deps?: CmsTaxonomyServerDeps,
): Promise<CmsCategoryRecord> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_WRITE, deps?.auth)
  return buildService(deps).createCategory(input)
}

export async function updateCategoryWithAuth(
  headers: Headers,
  input: UpdateCategoryInput,
  deps?: CmsTaxonomyServerDeps,
): Promise<CmsCategoryRecord> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_WRITE, deps?.auth)
  return buildService(deps).updateCategory(input)
}

export async function deleteCategoryWithAuth(
  headers: Headers,
  input: DeleteTaxonomyInput,
  deps?: CmsTaxonomyServerDeps,
): Promise<DeleteTaxonomyResult> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_WRITE, deps?.auth)
  return buildService(deps).deleteCategory(input)
}

export async function listTagsWithAuth(
  headers: Headers,
  deps?: CmsTaxonomyServerDeps,
): Promise<Array<CmsTagRecord>> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_READ, deps?.auth)
  return buildService(deps).listTags()
}

export async function createTagWithAuth(
  headers: Headers,
  input: CreateTagInput,
  deps?: CmsTaxonomyServerDeps,
): Promise<CmsTagRecord> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_WRITE, deps?.auth)
  return buildService(deps).createTag(input)
}

export async function updateTagWithAuth(
  headers: Headers,
  input: UpdateTagInput,
  deps?: CmsTaxonomyServerDeps,
): Promise<CmsTagRecord> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_WRITE, deps?.auth)
  return buildService(deps).updateTag(input)
}

export async function deleteTagWithAuth(
  headers: Headers,
  input: DeleteTaxonomyInput,
  deps?: CmsTaxonomyServerDeps,
): Promise<DeleteTaxonomyResult> {
  await requireAuthorizedSession(headers, PERMISSIONS.CMS_WRITE, deps?.auth)
  return buildService(deps).deleteTag(input)
}
