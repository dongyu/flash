import { db } from '#/db'
import { createAccountSettingsService } from '#/lib/account-settings-service'
import type {
  AccountProfile,
  ChangeMyPasswordInput,
  UpdateMyProfileInput,
} from '#/lib/account-settings-service'
import { auth } from '#/lib/auth'
import type { AuthInstance } from '#/lib/auth-shared'
import { PERMISSIONS } from '#/lib/permissions'
import type { AppDatabase } from '#/lib/role-service'
import { deleteObject, getStoragePublicUrl } from '#/lib/storage'
import { requireAuthorizedSession } from '#/lib/user-management.server'

export interface AccountSettingsServerDeps {
  db?: AppDatabase
  auth?: AuthInstance
  deleteStorageObject?: (key: string) => Promise<void>
  publicBaseUrl?: string
}

function buildService(deps?: AccountSettingsServerDeps) {
  return createAccountSettingsService(deps?.db ?? db, {
    auth: deps?.auth ?? auth,
    deleteStorageObject: deps?.deleteStorageObject ?? deleteObject,
    publicBaseUrl: deps?.publicBaseUrl ?? getStoragePublicUrl(),
  })
}

export async function updateMyProfileWithAuth(
  headers: Headers,
  input: UpdateMyProfileInput,
  deps?: AccountSettingsServerDeps,
): Promise<AccountProfile> {
  const session = await requireAuthorizedSession(
    headers,
    PERMISSIONS.ACCOUNT_MANAGE,
    deps?.auth,
  )
  return buildService(deps).updateMyProfile(session.user.id, input)
}

export async function changeMyPasswordWithAuth(
  headers: Headers,
  input: ChangeMyPasswordInput,
  deps?: AccountSettingsServerDeps,
): Promise<{ status: true }> {
  const session = await requireAuthorizedSession(
    headers,
    PERMISSIONS.ACCOUNT_MANAGE,
    deps?.auth,
  )
  return buildService(deps).changeMyPassword(session.user.id, input)
}
