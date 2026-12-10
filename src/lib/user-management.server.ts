import { db } from '#/db'
import { auth } from '#/lib/auth'
import { toServerSession } from '#/lib/auth-session'
import type { ServerSession } from '#/lib/auth-session'
import { getSessionFromHeaders } from '#/lib/auth-session.server'
import type { AuthInstance } from '#/lib/auth-shared'
import { PERMISSIONS, requirePermission } from '#/lib/permissions'
import type { Permission } from '#/lib/permissions'
import type { AppDatabase } from '#/lib/role-service'
import { deleteObject, getStoragePublicUrl } from '#/lib/storage'
import { createUserManagementService } from '#/lib/user-management-service'
import type {
  AvailableRoleOption,
  CreateUserInput,
  DeleteUserInput,
  DeleteUserResult,
  ListUsersQuery,
  ListUsersResult,
  ResetUserPasswordInput,
  SetUserStatusInput,
  UpdateUserInput,
  UserListItem,
} from '#/lib/user-management-service'

export interface ServerDeps {
  db?: AppDatabase
  auth?: AuthInstance
  deleteStorageObject?: (key: string) => Promise<void>
  publicBaseUrl?: string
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

function buildService(deps?: ServerDeps) {
  return createUserManagementService(deps?.db ?? db, {
    auth: deps?.auth ?? auth,
    deleteStorageObject: deps?.deleteStorageObject ?? deleteObject,
    publicBaseUrl: deps?.publicBaseUrl ?? getStoragePublicUrl(),
  })
}

export async function listUsersWithAuth(
  headers: Headers,
  query: ListUsersQuery = {},
  deps?: ServerDeps,
): Promise<ListUsersResult> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).listUsers(query)
}

export async function listAvailableRolesWithAuth(
  headers: Headers,
  deps?: ServerDeps,
): Promise<Array<AvailableRoleOption>> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).listAvailableRoles()
}

export async function createUserWithAuth(
  headers: Headers,
  input: CreateUserInput,
  deps?: ServerDeps,
): Promise<UserListItem> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).createUser(input)
}

export async function updateUserWithAuth(
  headers: Headers,
  input: UpdateUserInput,
  deps?: ServerDeps,
): Promise<UserListItem> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).updateUser(input)
}

export async function resetUserPasswordWithAuth(
  headers: Headers,
  input: ResetUserPasswordInput,
  deps?: ServerDeps,
): Promise<{ reset: true }> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  await buildService(deps).resetUserPassword(input)
  return { reset: true }
}

export async function setUserStatusWithAuth(
  headers: Headers,
  input: Omit<SetUserStatusInput, 'actorUserId'>,
  deps?: ServerDeps,
): Promise<UserListItem> {
  const session = await requireAuthorizedSession(
    headers,
    PERMISSIONS.USER_MANAGE,
    deps?.auth,
  )
  return buildService(deps).setUserStatus({
    ...input,
    actorUserId: session.user.id,
  })
}

export async function deleteUserWithAuth(
  headers: Headers,
  input: Omit<DeleteUserInput, 'actorUserId'>,
  deps?: ServerDeps,
): Promise<DeleteUserResult> {
  const session = await requireAuthorizedSession(
    headers,
    PERMISSIONS.USER_MANAGE,
    deps?.auth,
  )
  return buildService(deps).deleteUser({
    ...input,
    actorUserId: session.user.id,
  })
}
