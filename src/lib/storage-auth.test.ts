import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getRequestSession, requireSessionIfPrivate } from '#/lib/storage-auth'

const { getSessionMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
}))

vi.mock('#/lib/auth', () => ({
  auth: {
    api: {
      getSession: getSessionMock,
    },
  },
}))

beforeEach(() => {
  getSessionMock.mockReset()
})

describe('storage-auth', () => {
  it('returns null without checking auth when object is public', async () => {
    const request = new Request('https://example.com/api/files/uploads/a.txt')
    const response = await requireSessionIfPrivate(request, false)

    expect(response).toBeNull()
    expect(getSessionMock).not.toHaveBeenCalled()
  })

  it('returns 401 for private requests without an authenticated user', async () => {
    getSessionMock.mockResolvedValue(null)
    const request = new Request('https://example.com/api/files/private/a.txt')
    const response = await requireSessionIfPrivate(request, true)

    expect(response).not.toBeNull()
    expect(response?.status).toBe(401)
    await expect(response?.json()).resolves.toEqual({ error: 'Unauthorized' })
  })

  it('allows private requests when a session user exists', async () => {
    getSessionMock.mockResolvedValue({
      user: { id: 'user-1', name: 'Alice' },
    })
    const request = new Request('https://example.com/api/files/private/a.txt')

    await expect(requireSessionIfPrivate(request, true)).resolves.toBeNull()
  })

  it('returns null from getRequestSession when auth lookup throws', async () => {
    getSessionMock.mockRejectedValue(new Error('auth unavailable'))
    const request = new Request('https://example.com/api/files/private/a.txt')

    await expect(getRequestSession(request)).resolves.toBeNull()
  })
})
