import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import type {
  AvailableRoleOption,
  CreateUserInput,
  ListUsersQuery,
  ListUsersResult,
  UpdateUserInput,
  UserListItem,
  UserRoleSummary,
} from '#/lib/user-management-service'
import {
  createUserPayloadSchema,
  updateUserPayloadSchema,
} from '#/lib/user-validation'

export type {
  AvailableRoleOption,
  CreateUserInput,
  ListUsersQuery,
  ListUsersResult,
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
