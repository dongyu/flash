import { db } from '#/db'
import { auth } from '#/lib/auth'
import type { AuthInstance } from '#/lib/auth-shared'
import { createCmsMediaService } from '#/lib/cms-media-service'
import type {
  CmsMediaServiceDeps,
  DeleteMediaAssetResult,
  ListMediaAssetsQuery,
  ListMediaAssetsResult,
  MediaAssetItem,
  UploadMediaAssetInput,
} from '#/lib/cms-media-service'
import type { DeleteMediaAssetInput } from '#/lib/cms-media-validation'
import { PERMISSIONS } from '#/lib/permissions'
import type { AppDatabase } from '#/lib/role-service'
import {
  deleteObject,
  getObjectUrl,
  getStoragePublicUrl,
  uploadObject,
} from '#/lib/storage'
import { requireAuthorizedSession } from '#/lib/user-server-shared.server'

export interface CmsMediaServerDeps extends CmsMediaServiceDeps {
  db?: AppDatabase
  auth?: AuthInstance
}

function buildService(deps?: CmsMediaServerDeps) {
  return createCmsMediaService(deps?.db ?? db, {
    uploadStorageObject: deps?.uploadStorageObject ?? uploadObject,
    deleteStorageObject: deps?.deleteStorageObject ?? deleteObject,
    getStorageObjectUrl: deps?.getStorageObjectUrl ?? getObjectUrl,
    publicBaseUrl: deps?.publicBaseUrl ?? getStoragePublicUrl(),
  })
}

export async function listMediaAssetsWithAuth(
  headers: Headers,
  query: ListMediaAssetsQuery = {},
  deps?: CmsMediaServerDeps,
): Promise<ListMediaAssetsResult> {
  await requireAuthorizedSession(
    headers,
    PERMISSIONS.CMS_MEDIA,
    deps?.auth ?? auth,
  )
  return buildService(deps).listMediaAssets(query)
}

export async function uploadMediaAssetWithAuth(
  headers: Headers,
  input: Omit<UploadMediaAssetInput, 'uploadedById'>,
  deps?: CmsMediaServerDeps,
): Promise<MediaAssetItem> {
  const session = await requireAuthorizedSession(
    headers,
    PERMISSIONS.CMS_MEDIA,
    deps?.auth ?? auth,
  )
  return buildService(deps).uploadMediaAsset({
    ...input,
    uploadedById: session.user.id,
  })
}

export async function deleteMediaAssetWithAuth(
  headers: Headers,
  input: DeleteMediaAssetInput,
  deps?: CmsMediaServerDeps,
): Promise<DeleteMediaAssetResult> {
  await requireAuthorizedSession(
    headers,
    PERMISSIONS.CMS_MEDIA,
    deps?.auth ?? auth,
  )
  return buildService(deps).deleteMediaAsset(input.id)
}
