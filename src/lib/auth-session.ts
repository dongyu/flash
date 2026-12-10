import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'

import type { UserStatus } from '#/db/schema'
import { isValidPermission } from '#/lib/permissions'
import type { Permission } from '#/lib/permissions'

export interface ServerSessionRole {
  id: string
  code: string
  name: string
}

export interface ServerSessionUser {
  id: string
  name: string
  email: string
  image?: string | null
  username: string | null
  phone: string | null
  status: UserStatus
  role: ServerSessionRole | null
  permissions: Array<Permission>
}

export interface ServerSession {
  user: ServerSessionUser
}

export interface RawSessionUser {
  id: string
  name: string
  email: string
  image?: string | null
  username?: string | null
  phone?: string | null
  status?: string | null
  role?: ServerSessionRole | null
  permissions?: ReadonlyArray<string> | null
}

export function toServerSession(
  session: { user?: RawSessionUser | null } | null | undefined,
): ServerSession | null {
  if (!session?.user || session.user.status === 'disabled') {
    return null
  }

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
      username: session.user.username ?? null,
      phone: session.user.phone ?? null,
      status: 'active',
      role: session.user.role
        ? {
            id: session.user.role.id,
            code: session.user.role.code,
            name: session.user.role.name,
          }
        : null,
      permissions: (session.user.permissions ?? []).filter(isValidPermission),
    },
  }
}

export const getServerSession = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ServerSession | null> =>
    Sentry.startSpan({ name: 'auth.getServerSession' }, async () => {
      const [{ getRequestHeaders }, { getSessionFromHeaders }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/auth-session.server'),
        ])
      const session = await getSessionFromHeaders(getRequestHeaders())
      return toServerSession(session)
    }),
)
