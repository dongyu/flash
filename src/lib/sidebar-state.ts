import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'

export const SIDEBAR_COOKIE_NAME = 'sidebar_state'

export function parseSidebarDefaultOpen(
  cookieValue: string | undefined,
): boolean {
  return cookieValue !== 'false'
}

export const getSidebarDefaultOpen = createServerFn({ method: 'GET' }).handler(
  async (): Promise<boolean> =>
    Sentry.startSpan({ name: 'layout.getSidebarDefaultOpen' }, async () => {
      const { getCookie } = await import('@tanstack/react-start/server')
      return parseSidebarDefaultOpen(getCookie(SIDEBAR_COOKIE_NAME))
    }),
)
