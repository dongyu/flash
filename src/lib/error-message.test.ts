import { describe, expect, it } from 'vitest'

import { getErrorMessage } from '#/lib/error-message'

describe('getErrorMessage', () => {
  it('returns non-empty Error message', () => {
    expect(getErrorMessage(new Error('操作失败'), '默认错误')).toBe('操作失败')
  })

  it('returns fallback for blank Error messages and non-Error values', () => {
    expect(getErrorMessage(new Error('   '), '默认错误')).toBe('默认错误')
    expect(getErrorMessage('string error', '默认错误')).toBe('默认错误')
    expect(getErrorMessage(null, '默认错误')).toBe('默认错误')
  })
})
