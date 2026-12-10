import { describe, expect, it } from 'vitest'

import { resolveSafeRedirect } from '#/lib/auth-redirect'

describe('resolveSafeRedirect', () => {
  it('allows internal relative paths starting with a single slash', () => {
    expect(resolveSafeRedirect('/')).toBe('/')
    expect(resolveSafeRedirect('/notes')).toBe('/notes')
    expect(resolveSafeRedirect('/notes/42?tab=details#summary')).toBe(
      '/notes/42?tab=details#summary',
    )
    expect(resolveSafeRedirect('/@demo')).toBe('/@demo')
  })

  it('falls back to / for missing or non-string values', () => {
    expect(resolveSafeRedirect(undefined)).toBe('/')
    expect(resolveSafeRedirect(null)).toBe('/')
    expect(resolveSafeRedirect('')).toBe('/')
    expect(resolveSafeRedirect('   ')).toBe('/')
    expect(resolveSafeRedirect(123)).toBe('/')
    expect(resolveSafeRedirect(['/notes'])).toBe('/')
  })

  it('falls back to / for external URLs, protocol-relative paths, backslashes, and control characters', () => {
    expect(resolveSafeRedirect('https://evil.com')).toBe('/')
    expect(resolveSafeRedirect('http://evil.com/login')).toBe('/')
    expect(resolveSafeRedirect('javascript:alert(1)')).toBe('/')
    expect(resolveSafeRedirect('//evil.com')).toBe('/')
    expect(resolveSafeRedirect('///evil.com')).toBe('/')
    expect(resolveSafeRedirect('/\\evil.com')).toBe('/')
    expect(resolveSafeRedirect('\\evil.com')).toBe('/')
    expect(resolveSafeRedirect('/notes\\evil')).toBe('/')
    expect(resolveSafeRedirect('/\tevil.com')).toBe('/')
    expect(resolveSafeRedirect('/\n/evil.com')).toBe('/')
    expect(resolveSafeRedirect(' /notes')).toBe('/')
    expect(resolveSafeRedirect('/notes ')).toBe('/')
  })
})
