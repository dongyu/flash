import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Route as IndexFileRoute } from '#/routes/index'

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

function createHomeTestRouter() {
  const rootRoute = createRootRoute({
    component: () => <Outlet />,
  })

  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: IndexFileRoute.options.component,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <h1>登录页</h1>,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([indexRoute, loginRoute]),
    history: createMemoryHistory({
      initialEntries: ['/'],
    }),
  })
}

beforeEach(() => {
  useSessionMock.mockReset()
  signOutMock.mockReset()
})

describe('/ home route access and auth state', () => {
  it('remains publicly accessible and shows /login link when unauthenticated', async () => {
    useSessionMock.mockReturnValue({ data: null, isPending: false })

    const router = createHomeTestRouter()
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: 'Welcome to TanStack Start' }),
    ).toBeInTheDocument()
    const loginLink = screen.getByRole('link', { name: '登录' })
    expect(loginLink).toHaveAttribute('href', '/login')
    expect(
      screen.queryByRole('button', { name: 'Sign out' }),
    ).not.toBeInTheDocument()
  })

  it('shows loading state without login link while session is pending', async () => {
    useSessionMock.mockReturnValue({ data: null, isPending: true })

    const router = createHomeTestRouter()
    const { container } = render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: 'Welcome to TanStack Start' }),
    ).toBeInTheDocument()
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '登录' })).not.toBeInTheDocument()
  })

  it('shows BetterAuthHeader avatar and sign out without login link when authenticated', async () => {
    useSessionMock.mockReturnValue({
      data: {
        user: {
          name: 'Bob',
          image: 'https://example.com/avatar.png',
        },
      },
      isPending: false,
    })

    const router = createHomeTestRouter()
    const { container } = render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument()
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      'https://example.com/avatar.png',
    )
    expect(screen.queryByRole('link', { name: '登录' })).not.toBeInTheDocument()
  })

  it('switches from authenticated header to login link after signing out', async () => {
    const user = userEvent.setup()
    let sessionUser: { name: string; image: string | null } | null = {
      name: 'Alice',
      image: null,
    }
    const listeners = new Set<() => void>()

    useSessionMock.mockImplementation(() => {
      const [, setTick] = useState(0)

      useEffect(() => {
        const listener = () => setTick((tick) => tick + 1)
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      }, [])

      return {
        data: sessionUser ? { user: sessionUser } : null,
        isPending: false,
      }
    })
    signOutMock.mockImplementation(async () => {
      sessionUser = null
      for (const listener of listeners) {
        listener()
      }
    })

    const router = createHomeTestRouter()
    render(<RouterProvider router={router} />)

    expect(await screen.findByText('A')).toBeInTheDocument()
    const signOutButton = screen.getByRole('button', { name: 'Sign out' })
    expect(screen.queryByRole('link', { name: '登录' })).not.toBeInTheDocument()

    await user.click(signOutButton)
    expect(signOutMock).toHaveBeenCalledTimes(1)

    expect(await screen.findByRole('link', { name: '登录' })).toHaveAttribute(
      'href',
      '/login',
    )
    expect(
      screen.queryByRole('button', { name: 'Sign out' }),
    ).not.toBeInTheDocument()
  })
})
