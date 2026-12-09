import { Link, createFileRoute } from '@tanstack/react-router'

import { buttonVariants } from '#/components/ui/button'
import BetterAuthHeader from '#/integrations/better-auth/header-user'
import { authClient } from '#/lib/auth-client'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const { data: session, isPending } = authClient.useSession()

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <span className="text-lg font-semibold">Flash</span>
        <div className="flex items-center gap-3">
          <BetterAuthHeader />
          {!isPending && !session?.user ? (
            <Link
              to="/login"
              className={buttonVariants({ variant: 'outline' })}
            >
              登录
            </Link>
          ) : null}
        </div>
      </div>
      <h1 className="text-4xl font-bold">Welcome to TanStack Start</h1>
      <p className="mt-4 text-lg">
        Edit <code>src/routes/index.tsx</code> to get started.
      </p>
    </div>
  )
}
