import type { ErrorInfo } from 'react'
import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import type { AnyRouter } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { routeTree } from './routeTree.gen'

const captureClientRouterError = createIsomorphicFn()
  .client((error: unknown, errorInfo: ErrorInfo) => {
    void import('./lib/sentry.client').then(({ captureRouterError }) => {
      captureRouterError(error, errorInfo)
    })
  })
  .server(() => {})

const initClientSentryOnClient = createIsomorphicFn()
  .client((router: AnyRouter) => {
    void import('./lib/sentry.client').then(({ initClientSentry }) => {
      initClientSentry(router)
    })
  })
  .server(() => {})

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultOnCatch: (error, errorInfo) => {
      captureClientRouterError(error, errorInfo)
    },
  })

  initClientSentryOnClient(router)

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
