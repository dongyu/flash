import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useIsMobile } from '#/hooks/use-mobile'

const originalInnerWidth = window.innerWidth
const originalMatchMedia = window.matchMedia

function setupViewport(width: number) {
  let changeListener: (() => void) | undefined
  const removeEventListener = vi.fn()

  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })

  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: width < 768,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: (_event: string, listener: () => void) => {
      changeListener = listener
    },
    removeEventListener,
    dispatchEvent: vi.fn(),
  }))

  return {
    triggerResize(nextWidth: number) {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: nextWidth,
      })
      changeListener?.()
    },
    removeEventListener,
  }
}

afterEach(() => {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: originalInnerWidth,
  })
  window.matchMedia = originalMatchMedia
})

describe('useIsMobile', () => {
  it('returns false on desktop viewports and updates on media query change', () => {
    const viewport = setupViewport(1024)
    const { result, unmount } = renderHook(() => useIsMobile())

    expect(result.current).toBe(false)

    act(() => {
      viewport.triggerResize(500)
    })
    expect(result.current).toBe(true)

    unmount()
    expect(viewport.removeEventListener).toHaveBeenCalledTimes(1)
  })

  it('returns true on mobile viewports', () => {
    setupViewport(375)
    const { result } = renderHook(() => useIsMobile())

    expect(result.current).toBe(true)
  })
})
