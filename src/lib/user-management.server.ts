import { PERMISSIONS } from '#/lib/permissions'
import { createUserManagementService } from '#/lib/user-management-service'
import type {
  AvailableRoleOption,
  CreateUserInput,
  DeleteUserInput,
  DeleteUserResult,
  ExportUsersQuery,
  ListUsersQuery,
  ListUsersResult,
  ResetUserPasswordInput,
  SetUserStatusInput,
  UpdateUserInput,
  UserListItem,
} from '#/lib/user-management-service'
import {
  requireAuthorizedSession,
  resolveUserServerDeps,
} from '#/lib/user-server-shared.server'
import type { UserServerDeps } from '#/lib/user-server-shared.server'

export type UserManagementServerDeps = UserServerDeps

function buildService(deps?: UserManagementServerDeps) {
  const resolved = resolveUserServerDeps(deps)
  return createUserManagementService(resolved.db, resolved.serviceDeps)
}

export async function listUsersWithAuth(
  headers: Headers,
  query: ListUsersQuery = {},
  deps?: UserManagementServerDeps,
): Promise<ListUsersResult> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).listUsers(query)
}

export async function exportUsersWithAuth(
  headers: Headers,
  query: ExportUsersQuery = {},
  deps?: UserManagementServerDeps,
): Promise<Array<UserListItem>> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).exportUsers(query)
}

export async function listAvailableRolesWithAuth(
  headers: Headers,
  deps?: UserManagementServerDeps,
): Promise<Array<AvailableRoleOption>> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).listAvailableRoles()
}

export async function createUserWithAuth(
  headers: Headers,
  input: CreateUserInput,
  deps?: UserManagementServerDeps,
): Promise<UserListItem> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).createUser(input)
}

export async function updateUserWithAuth(
  headers: Headers,
  input: UpdateUserInput,
  deps?: UserManagementServerDeps,
): Promise<UserListItem> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  return buildService(deps).updateUser(input)
}

export async function resetUserPasswordWithAuth(
  headers: Headers,
  input: ResetUserPasswordInput,
  deps?: UserManagementServerDeps,
): Promise<{ reset: true }> {
  await requireAuthorizedSession(headers, PERMISSIONS.USER_MANAGE, deps?.auth)
  await buildService(deps).resetUserPassword(input)
  return { reset: true }
}

export async function setUserStatusWithAuth(
  headers: Headers,
  input: Omit<SetUserStatusInput, 'actorUserId'>,
  deps?: UserManagementServerDeps,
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
  deps?: UserManagementServerDeps,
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
