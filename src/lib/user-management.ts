import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import type {
  AvailableRoleOption,
  ListUsersQuery,
  ListUsersResult,
  UserListItem,
  UserRoleSummary,
} from '#/lib/user-management-service'

export type {
  AvailableRoleOption,
  ListUsersQuery,
  ListUsersResult,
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
