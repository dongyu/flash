import { createFileRoute, redirect } from '@tanstack/react-router'

import { getServerSession } from '#/lib/auth-session'

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ location }) => {
    const session = await getServerSession()
    if (!session?.user) {
      throw redirect({
        to: '/login',
        search: { redirect: location.href },
      })
    }

    return { user: session.user }
  },
})
