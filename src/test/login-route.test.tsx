import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Route as IndexFileRoute } from '#/routes/index'
import { Route as LoginFileRoute } from '#/routes/login'

const {
  signInUsernameMock,
  useSessionMock,
  signOutMock,
  getServerSessionMock,
} = vi.hoisted(() => ({
  signInUsernameMock: vi.fn(),
  useSessionMock: vi.fn(),
  signOutMock: vi.fn(),
  getServerSessionMock: vi.fn(),
}))

vi.mock('#/lib/auth-client', () => ({
  authClient: {
    signIn: {
      username: signInUsernameMock,
    },
    useSession: useSessionMock,
    signOut: signOutMock,
  },
}))

vi.mock('#/lib/auth-session', () => ({
  getServerSession: getServerSessionMock,
}))

function createTestRouter(initialEntry: string) {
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
    validateSearch: LoginFileRoute.options.validateSearch,
    beforeLoad: LoginFileRoute.options.beforeLoad,
    component: LoginFileRoute.options.component,
  })

  const notesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/notes',
    component: () => <h1>Notes Page</h1>,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([indexRoute, loginRoute, notesRoute]),
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

beforeEach(() => {
  signInUsernameMock.mockReset()
  useSessionMock.mockReset()
  signOutMock.mockReset()
  getServerSessionMock.mockReset()
  getServerSessionMock.mockResolvedValue(null)
})

describe('/login and / route integration', () => {
  it('shows login link on / when unauthenticated and navigates to /login', async () => {
    const user = userEvent.setup()
    useSessionMock.mockReturnValue({ data: null, isPending: false })

    const router = createTestRouter('/')
    render(<RouterProvider router={router} />)

    const loginLink = await screen.findByRole('link', { name: '登录' })
    expect(loginLink).toHaveAttribute('href', '/login')

    await user.click(loginLink)

    expect(
      await screen.findByRole('heading', { name: '登录 Flash' }),
    ).toBeInTheDocument()
  })

  it('redirects to / on successful login and shows BetterAuthHeader with sign out', async () => {
    const user = userEvent.setup()
    let sessionUser: { name: string; image: string | null } | null = null

    useSessionMock.mockImplementation(() => ({
      data: sessionUser ? { user: sessionUser } : null,
      isPending: false,
    }))
    signInUsernameMock.mockImplementation(async () => {
      sessionUser = { name: 'Demo User', image: null }
      return { data: { user: sessionUser }, error: null }
    })

    const router = createTestRouter('/login')
    render(<RouterProvider router={router} />)

    await user.type(await screen.findByLabelText('账号'), 'DEMO')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument()
    expect(screen.getByText('D')).toBeInTheDocument()
  })

  it('redirects authenticated users away from /login to /', async () => {
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    getServerSessionMock.mockResolvedValue({ user: authenticatedUser })
    useSessionMock.mockReturnValue({
      data: { user: authenticatedUser },
      isPending: false,
    })

    const router = createTestRouter('/login')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: '登录 Flash' }),
    ).not.toBeInTheDocument()
  })

  it('navigates to a safe internal redirect path after successful login', async () => {
    const user = userEvent.setup()
    useSessionMock.mockReturnValue({ data: null, isPending: false })
    signInUsernameMock.mockResolvedValue({
      data: { user: { name: 'Demo User', image: null } },
      error: null,
    })

    const router = createTestRouter('/login?redirect=%2Fnotes%3Ftab%3D1%23top')
    render(<RouterProvider router={router} />)

    await user.type(await screen.findByLabelText('账号'), 'demo')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    await waitFor(() => {
      expect(router.state.location.href).toBe('/notes?tab=1#top')
    })
    expect(
      await screen.findByRole('heading', { name: 'Notes Page' }),
    ).toBeInTheDocument()
  })

  it.each([
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    'javascript:alert(1)',
  ])(
    'falls back to / after login when redirect is unsafe (%s)',
    async (unsafeTarget) => {
      const user = userEvent.setup()
      useSessionMock.mockReturnValue({ data: null, isPending: false })
      signInUsernameMock.mockResolvedValue({
        data: { user: { name: 'Demo User', image: null } },
        error: null,
      })

      const router = createTestRouter(
        `/login?redirect=${encodeURIComponent(unsafeTarget)}`,
      )
      render(<RouterProvider router={router} />)

      await user.type(await screen.findByLabelText('账号'), 'demo')
      await user.type(screen.getByLabelText('密码'), 'Password123!')
      await user.click(screen.getByRole('button', { name: '登录' }))

      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/')
      })
      expect(
        await screen.findByRole('heading', {
          name: 'Welcome to TanStack Start',
        }),
      ).toBeInTheDocument()
    },
  )
})
