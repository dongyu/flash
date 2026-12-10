import { db } from '#/db'
import { auth } from '#/lib/auth'
import { toServerSession } from '#/lib/auth-session'
import type { ServerSession } from '#/lib/auth-session'
import { getSessionFromHeaders } from '#/lib/auth-session.server'
import type { AuthInstance } from '#/lib/auth-shared'
import { requirePermission } from '#/lib/permissions'
import type { Permission } from '#/lib/permissions'
import type { AppDatabase } from '#/lib/role-service'
import { deleteObject, getStoragePublicUrl } from '#/lib/storage'
import type { UserServiceDeps } from '#/lib/user-service-shared'

export interface UserServerDeps {
  db?: AppDatabase
  auth?: AuthInstance
  deleteStorageObject?: (key: string) => Promise<void>
  publicBaseUrl?: string
}

export function resolveUserServerDeps(deps?: UserServerDeps): {
  db: AppDatabase
  serviceDeps: UserServiceDeps
} {
  return {
    db: deps?.db ?? db,
    serviceDeps: {
      auth: deps?.auth ?? auth,
      deleteStorageObject: deps?.deleteStorageObject ?? deleteObject,
      publicBaseUrl: deps?.publicBaseUrl ?? getStoragePublicUrl(),
    },
  }
}

export async function requireAuthorizedSession(
  headers: Headers,
  permission: Permission,
  authInstance: AuthInstance = auth,
): Promise<ServerSession> {
  const session = await getSessionFromHeaders(headers, authInstance)
  const serverSession = toServerSession(session)
  requirePermission(serverSession, permission)
  return serverSession!
}
