import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  SIDEBAR_COOKIE_NAME,
  getSidebarDefaultOpen,
  parseSidebarDefaultOpen,
} from '#/lib/sidebar-state'

const { getCookieMock, startSpanMock } = vi.hoisted(() => ({
  getCookieMock: vi.fn(),
  startSpanMock: vi.fn(
    async (_options: { name: string }, callback: () => Promise<boolean>) =>
      callback(),
  ),
}))

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => ({
    handler: (fn: () => Promise<boolean>) => fn,
  }),
}))

vi.mock('@tanstack/react-start/server', () => ({
  getCookie: getCookieMock,
}))

vi.mock('@sentry/tanstackstart-react', () => ({
  startSpan: startSpanMock,
}))

beforeEach(() => {
  getCookieMock.mockReset()
  startSpanMock.mockClear()
})

describe('parseSidebarDefaultOpen', () => {
  it('uses sidebar_state as the cookie name', () => {
    expect(SIDEBAR_COOKIE_NAME).toBe('sidebar_state')
  })

  it('defaults to expanded when cookie is absent or true', () => {
    expect(parseSidebarDefaultOpen(undefined)).toBe(true)
    expect(parseSidebarDefaultOpen('true')).toBe(true)
    expect(parseSidebarDefaultOpen('')).toBe(true)
  })

  it('returns collapsed when sidebar_state cookie is false', () => {
    expect(parseSidebarDefaultOpen('false')).toBe(false)
  })
})

describe('getSidebarDefaultOpen', () => {
  it('reads sidebar_state cookie inside a Sentry span', async () => {
    getCookieMock.mockReturnValueOnce('false')
    await expect(getSidebarDefaultOpen()).resolves.toBe(false)
    expect(getCookieMock).toHaveBeenCalledWith('sidebar_state')
    expect(startSpanMock).toHaveBeenCalledWith(
      { name: 'layout.getSidebarDefaultOpen' },
      expect.any(Function),
    )

    getCookieMock.mockReturnValueOnce(undefined)
    await expect(getSidebarDefaultOpen()).resolves.toBe(true)
    expect(getCookieMock).toHaveBeenCalledTimes(2)
  })
})
