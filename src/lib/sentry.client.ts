import * as Sentry from '@sentry/tanstackstart-react'
import type { AnyRouter } from '@tanstack/react-router'
import type { ErrorInfo } from 'react'

let initialized = false

export function initClientSentry(router: AnyRouter): void {
  if (initialized) return
  initialized = true

  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return

  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    integrations: [
      Sentry.tanstackRouterBrowserTracingIntegration(router),
      Sentry.replayIntegration(),
    ],
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  })
}

export function captureRouterError(error: unknown, errorInfo: ErrorInfo): void {
  if (!Sentry.isInitialized()) return
  Sentry.captureException(error, {
    contexts: {
      react: {
        componentStack: errorInfo.componentStack ?? undefined,
      },
    },
  })
}
