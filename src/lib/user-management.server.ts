import { db } from '#/db'
import { auth } from '#/lib/auth'
import { toServerSession } from '#/lib/auth-session'
import type { ServerSession } from '#/lib/auth-session'
import { getSessionFromHeaders } from '#/lib/auth-session.server'
import type { AuthInstance } from '#/lib/auth-shared'
import { PERMISSIONS, requirePermission } from '#/lib/permissions'
import type { Permission } from '#/lib/permissions'
import type { AppDatabase } from '#/lib/role-service'
import { createUserManagementService } from '#/lib/user-management-service'
import type {
  AvailableRoleOption,
  ListUsersQuery,
  ListUsersResult,
} from '#/lib/user-management-service'

export interface ServerDeps {
  db?: AppDatabase
  auth?: AuthInstance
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

export async function listUsersWithAuth(
  headers: Headers,
  query: ListUsersQuery = {},
  deps?: ServerDeps,
): Promise<ListUsersResult> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  const userService = createUserManagementService(deps?.db ?? db)
  return userService.listUsers(query)
}

export async function listAvailableRolesWithAuth(
  headers: Headers,
  deps?: ServerDeps,
): Promise<Array<AvailableRoleOption>> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  const userService = createUserManagementService(deps?.db ?? db)
  return userService.listAvailableRoles()
}
