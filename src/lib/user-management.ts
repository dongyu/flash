import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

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
  UserRoleSummary,
} from '#/lib/user-management-service'
import {
  createUserPayloadSchema,
  deleteUserPayloadSchema,
  resetUserPasswordPayloadSchema,
  setUserStatusPayloadSchema,
  updateUserPayloadSchema,
} from '#/lib/user-validation'

export type {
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
  UserRoleSummary,
}

const listUsersInputSchema = z.object({
  search: z.string().optional(),
  roleId: z.string().optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
})

export const listUsersFn = createServerFn({ method: 'GET' })
  .validator((input?: ListUsersQuery): ListUsersQuery => {
    return listUsersInputSchema.parse(input ?? {})
  })
  .handler(async ({ data }): Promise<ListUsersResult> =>
    Sentry.startSpan({ name: 'users.list' }, async () => {
      const [{ getRequestHeaders }, { listUsersWithAuth }] = await Promise.all([
        import('@tanstack/react-start/server'),
        import('#/lib/user-management.server'),
      ])
      return listUsersWithAuth(getRequestHeaders(), data)
    }),
  )

export const listAvailableRolesFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Array<AvailableRoleOption>> =>
    Sentry.startSpan({ name: 'users.listAvailableRoles' }, async () => {
      const [{ getRequestHeaders }, { listAvailableRolesWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/user-management.server'),
        ])
      return listAvailableRolesWithAuth(getRequestHeaders())
    }),
)

export const createUserFn = createServerFn({ method: 'POST' })
  .validator((input: CreateUserInput): CreateUserInput => {
    return createUserPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<UserListItem> =>
    Sentry.startSpan({ name: 'users.create' }, async () => {
      const [{ getRequestHeaders }, { createUserWithAuth }] = await Promise.all(
        [
          import('@tanstack/react-start/server'),
          import('#/lib/user-management.server'),
        ],
      )
      return createUserWithAuth(getRequestHeaders(), data)
    }),
  )

export const updateUserFn = createServerFn({ method: 'POST' })
  .validator((input: UpdateUserInput): UpdateUserInput => {
    return updateUserPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<UserListItem> =>
    Sentry.startSpan({ name: 'users.update' }, async () => {
      const [{ getRequestHeaders }, { updateUserWithAuth }] = await Promise.all(
        [
          import('@tanstack/react-start/server'),
          import('#/lib/user-management.server'),
        ],
      )
      return updateUserWithAuth(getRequestHeaders(), data)
    }),
  )

export const resetUserPasswordFn = createServerFn({ method: 'POST' })
  .validator((input: ResetUserPasswordInput): ResetUserPasswordInput => {
    return resetUserPasswordPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<{ reset: true }> =>
    Sentry.startSpan({ name: 'users.resetPassword' }, async () => {
      const [{ getRequestHeaders }, { resetUserPasswordWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/user-management.server'),
        ])
      return resetUserPasswordWithAuth(getRequestHeaders(), data)
    }),
  )

export type ClientSetUserStatusInput = Omit<SetUserStatusInput, 'actorUserId'>

export const setUserStatusFn = createServerFn({ method: 'POST' })
  .validator((input: ClientSetUserStatusInput): ClientSetUserStatusInput => {
    return setUserStatusPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<UserListItem> =>
    Sentry.startSpan({ name: 'users.setStatus' }, async () => {
      const [{ getRequestHeaders }, { setUserStatusWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/user-management.server'),
        ])
      return setUserStatusWithAuth(getRequestHeaders(), data)
    }),
  )

export type ClientDeleteUserInput = Omit<DeleteUserInput, 'actorUserId'>

export const deleteUserFn = createServerFn({ method: 'POST' })
  .validator((input: ClientDeleteUserInput): ClientDeleteUserInput => {
    return deleteUserPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<DeleteUserResult> =>
    Sentry.startSpan({ name: 'users.delete' }, async () => {
      const [{ getRequestHeaders }, { deleteUserWithAuth }] = await Promise.all(
        [
          import('@tanstack/react-start/server'),
          import('#/lib/user-management.server'),
        ],
      )
      return deleteUserWithAuth(getRequestHeaders(), data)
    }),
  )
