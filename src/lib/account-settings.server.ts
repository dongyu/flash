import { createAccountSettingsService } from '#/lib/account-settings-service'
import type {
  AccountProfile,
  ChangeMyPasswordInput,
  UpdateMyProfileInput,
} from '#/lib/account-settings-service'
import { PERMISSIONS } from '#/lib/permissions'
import {
  requireAuthorizedSession,
  resolveUserServerDeps,
} from '#/lib/user-server-shared.server'
import type { UserServerDeps } from '#/lib/user-server-shared.server'

export type AccountSettingsServerDeps = UserServerDeps

function buildService(deps?: AccountSettingsServerDeps) {
  const resolved = resolveUserServerDeps(deps)
  return createAccountSettingsService(resolved.db, resolved.serviceDeps)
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
