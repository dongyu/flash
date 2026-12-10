import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'

export interface ServerSessionUser {
  id: string
  name: string
  email: string
  image?: string | null
}

export interface ServerSession {
  user: ServerSessionUser
}

export function toServerSession(
  session: { user?: ServerSessionUser | null } | null | undefined,
): ServerSession | null {
  if (!session?.user) {
    return null
  }

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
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
