import { describe, expect, it } from 'vitest'

import {
  SIDEBAR_COOKIE_NAME,
  parseSidebarDefaultOpen,
} from '#/lib/sidebar-state'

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
