import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import BetterAuthHeader from '#/integrations/better-auth/header-user'

const { useSessionMock, signOutMock } = vi.hoisted(() => ({
  useSessionMock: vi.fn(),
  signOutMock: vi.fn(),
}))

vi.mock('#/lib/auth-client', () => ({
  authClient: {
    useSession: useSessionMock,
    signOut: signOutMock,
  },
}))

beforeEach(() => {
  useSessionMock.mockReset()
  signOutMock.mockReset()
})

describe('BetterAuthHeader', () => {
  it('renders a loading placeholder while session is pending', () => {
    useSessionMock.mockReturnValue({ data: null, isPending: true })
    const { container } = render(<BetterAuthHeader />)

    expect(container.querySelector('.animate-pulse')).toBeInTheDocument()
  })

  it('renders nothing when unauthenticated', () => {
    useSessionMock.mockReturnValue({ data: null, isPending: false })
    const { container } = render(<BetterAuthHeader />)

    expect(container).toBeEmptyDOMElement()
  })

  it('renders initial fallback and signs out on click', async () => {
    const user = userEvent.setup()
    useSessionMock.mockReturnValue({
      data: { user: { name: 'alice', image: null } },
      isPending: false,
    })

    render(<BetterAuthHeader />)

    expect(screen.getByText('A')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(signOutMock).toHaveBeenCalledTimes(1)
  })

  it('renders user avatar image when available', () => {
    useSessionMock.mockReturnValue({
      data: {
        user: {
          name: 'Bob',
          image: 'https://example.com/avatar.png',
        },
      },
      isPending: false,
    })

    const { container } = render(<BetterAuthHeader />)
    const img = container.querySelector('img')
    expect(img).toHaveAttribute('src', 'https://example.com/avatar.png')
  })
})
