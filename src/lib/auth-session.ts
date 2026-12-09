import { createServerFn } from '@tanstack/react-start'

export interface ServerSessionUser {
  id: string
  name: string
  email: string
}

export interface ServerSession {
  user: ServerSessionUser
}

export const getServerSession = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ServerSession | null> => {
    const [{ getRequestHeaders }, { getSessionFromHeaders }] =
      await Promise.all([
        import('@tanstack/react-start/server'),
        import('#/lib/auth-session.server'),
      ])
    const session = await getSessionFromHeaders(getRequestHeaders())
    if (!session?.user) {
      return null
    }

    return {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      },
    }
  },
)
