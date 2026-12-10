import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { Zap } from 'lucide-react'

import { LoginForm } from '#/components/login-form'
import { resolveSafeRedirect } from '#/lib/auth-redirect'
import { getServerSession } from '#/lib/auth-session'

interface LoginSearch {
  redirect?: string
}

function resolveLoginRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }

  const safeRedirect = resolveSafeRedirect(value)
  const parsed = new URL(safeRedirect, 'https://flash.local')
  const normalizedPathname = parsed.pathname.replace(/\/+$/, '') || '/'
  if (normalizedPathname === '/login') {
    return '/'
  }

  return safeRedirect
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const redirectTarget = resolveLoginRedirect(search.redirect)
    return redirectTarget ? { redirect: redirectTarget } : {}
  },
  beforeLoad: async ({ search }) => {
    const session = await getServerSession()
    if (session?.user) {
      throw redirect({ href: resolveLoginRedirect(search.redirect) ?? '/' })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const navigate = Route.useNavigate()
  const { redirect: redirectTarget } = Route.useSearch()

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center gap-2 md:justify-start">
          <Link to="/" className="flex items-center gap-2 font-medium">
            <div className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Zap className="size-4" />
            </div>
            <span>Flash</span>
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">
            <LoginForm
              onSuccess={() => navigate({ href: redirectTarget ?? '/' })}
            />
          </div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-neutral-950 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.16),transparent_48%),radial-gradient(circle_at_75%_75%,rgba(163,163,163,0.14),transparent_52%)]" />
        <svg
          aria-hidden="true"
          className="absolute inset-0 h-full w-full opacity-25"
          viewBox="0 0 800 800"
          fill="none"
        >
          <defs>
            <pattern
              id="login-grid"
              width="64"
              height="64"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 64 0 L 0 0 0 64"
                stroke="currentColor"
                strokeWidth="1"
                className="text-neutral-500"
              />
            </pattern>
          </defs>
          <rect width="800" height="800" fill="url(#login-grid)" />
          <circle
            cx="400"
            cy="400"
            r="180"
            stroke="currentColor"
            strokeWidth="1.5"
            className="text-neutral-400"
          />
          <circle
            cx="400"
            cy="400"
            r="280"
            stroke="currentColor"
            strokeWidth="1"
            className="text-neutral-600"
          />
        </svg>
        <div className="relative flex h-full flex-col justify-end p-10 text-neutral-100">
          <div className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Zap className="size-5" />
            <span>Flash</span>
          </div>
        </div>
      </div>
    </div>
  )
}
