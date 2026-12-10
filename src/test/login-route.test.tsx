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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as LoginFileRoute } from '#/routes/login'

const { signInUsernameMock, getServerSessionMock, getSidebarDefaultOpenMock } =
  vi.hoisted(() => ({
    signInUsernameMock: vi.fn(),
    getServerSessionMock: vi.fn(),
    getSidebarDefaultOpenMock: vi.fn(),
  }))

vi.mock('#/lib/auth-client', () => ({
  authClient: {
    signIn: {
      username: signInUsernameMock,
    },
  },
}))

vi.mock('#/lib/auth-session', () => ({
  getServerSession: getServerSessionMock,
}))

vi.mock('#/lib/sidebar-state', () => ({
  getSidebarDefaultOpen: getSidebarDefaultOpenMock,
}))

function createTestRouter(initialEntry: string) {
  const rootRoute = createRootRoute({
    component: () => <Outlet />,
  })

  const authenticatedRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_authenticated',
    beforeLoad: AuthenticatedFileRoute.options.beforeLoad,
    loader: AuthenticatedFileRoute.options.loader,
    component: AuthenticatedFileRoute.options.component,
  })

  const indexRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/',
    component: HomeOverviewFileRoute.options.component,
  })

  const notesRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/notes',
    component: () => <h1>Notes Page</h1>,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: LoginFileRoute.options.validateSearch,
    beforeLoad: LoginFileRoute.options.beforeLoad,
    component: LoginFileRoute.options.component,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([
      authenticatedRoute.addChildren([indexRoute, notesRoute]),
      loginRoute,
    ]),
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

const originalMatchMedia = window.matchMedia

beforeEach(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
  signInUsernameMock.mockReset()
  getServerSessionMock.mockReset()
  getSidebarDefaultOpenMock.mockReset()
  getServerSessionMock.mockResolvedValue(null)
  getSidebarDefaultOpenMock.mockResolvedValue(true)
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
})

describe('/login and _authenticated route integration', () => {
  it('redirects unauthenticated visitors from / to /login?redirect=/ and returns to / after sign-in', async () => {
    const user = userEvent.setup()
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    let currentSession: { user: typeof authenticatedUser } | null = null

    getServerSessionMock.mockImplementation(async () => currentSession)
    signInUsernameMock.mockImplementation(async () => {
      currentSession = { user: authenticatedUser }
      return { data: { user: authenticatedUser }, error: null }
    })

    const router = createTestRouter('/')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toEqual({ redirect: '/' })
    expect(
      await screen.findByRole('heading', { name: '登录 Flash' }),
    ).toBeInTheDocument()

    await user.type(screen.getByLabelText('账号'), 'DEMO')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/欢迎回来，Demo User/)).toBeInTheDocument()
  })

  it('preserves query and hash across _authenticated guard redirect and returns after sign-in', async () => {
    const user = userEvent.setup()
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    let currentSession: { user: typeof authenticatedUser } | null = null

    getServerSessionMock.mockImplementation(async () => currentSession)
    signInUsernameMock.mockImplementation(async () => {
      currentSession = { user: authenticatedUser }
      return { data: { user: authenticatedUser }, error: null }
    })

    const router = createTestRouter('/notes?tab=1#top')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toEqual({
      redirect: '/notes?tab=1#top',
    })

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

  it('shows error message on failed login and allows retrying to reach /', async () => {
    const user = userEvent.setup()
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    let currentSession: { user: typeof authenticatedUser } | null = null

    getServerSessionMock.mockImplementation(async () => currentSession)
    signInUsernameMock
      .mockResolvedValueOnce({
        data: null,
        error: { status: 401, message: 'Invalid username or password' },
      })
      .mockImplementationOnce(async () => {
        currentSession = { user: authenticatedUser }
        return { data: { user: authenticatedUser }, error: null }
      })

    const router = createTestRouter('/login')
    render(<RouterProvider router={router} />)

    await user.type(await screen.findByLabelText('账号'), 'demo')
    await user.type(screen.getByLabelText('密码'), 'wrong')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('账号或密码错误')
    expect(router.state.location.pathname).toBe('/login')

    await user.clear(screen.getByLabelText('密码'))
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()
  })

  it('shows disabled-account message on /login when sign-in returns USER_DISABLED', async () => {
    const user = userEvent.setup()
    signInUsernameMock.mockResolvedValueOnce({
      data: null,
      error: {
        code: 'USER_DISABLED',
        message: '账号已被禁用，无法登录',
        status: 403,
      },
    })

    const router = createTestRouter('/login')
    render(<RouterProvider router={router} />)

    await user.type(await screen.findByLabelText('账号'), 'disabled_user')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '账号已被禁用，无法登录',
    )
    expect(router.state.location.pathname).toBe('/login')
  })

  it('redirects authenticated users away from /login to / when no redirect param is given', async () => {
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    getServerSessionMock.mockResolvedValue({ user: authenticatedUser })

    const router = createTestRouter('/login')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: '登录 Flash' }),
    ).not.toBeInTheDocument()
  })

  it('redirects authenticated users away from /login to a safe redirect target', async () => {
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    getServerSessionMock.mockResolvedValue({ user: authenticatedUser })

    const router = createTestRouter('/login?redirect=%2Fnotes%3Ftab%3D1%23top')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.href).toBe('/notes?tab=1#top')
    })
    expect(
      await screen.findByRole('heading', { name: 'Notes Page' }),
    ).toBeInTheDocument()
  })

  it('redirects authenticated users away from /login to / when redirect param is unsafe', async () => {
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    getServerSessionMock.mockResolvedValue({ user: authenticatedUser })

    const router = createTestRouter('/login?redirect=https%3A%2F%2Fevil.com')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()
  })

  it('redirects authenticated users away from /login to / without looping when redirect points to /login', async () => {
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    getServerSessionMock.mockResolvedValue({ user: authenticatedUser })

    const router = createTestRouter('/login?redirect=%2Flogin%3Ffoo%3Dbar')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()
    expect(getServerSessionMock).toHaveBeenCalledTimes(2)
  })

  it('navigates to / after sign-in when redirect points to /login', async () => {
    const user = userEvent.setup()
    const authenticatedUser = {
      id: 'user-1',
      name: 'Demo User',
      email: 'demo@example.com',
      image: null,
    }
    let currentSession: { user: typeof authenticatedUser } | null = null

    getServerSessionMock.mockImplementation(async () => currentSession)
    signInUsernameMock.mockImplementation(async () => {
      currentSession = { user: authenticatedUser }
      return { data: { user: authenticatedUser }, error: null }
    })

    const router = createTestRouter('/login?redirect=%2Flogin')
    render(<RouterProvider router={router} />)

    await user.type(await screen.findByLabelText('账号'), 'demo')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('heading', { name: '概览' }),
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
      const authenticatedUser = {
        id: 'user-1',
        name: 'Demo User',
        email: 'demo@example.com',
        image: null,
      }
      let currentSession: { user: typeof authenticatedUser } | null = null

      getServerSessionMock.mockImplementation(async () => currentSession)
      signInUsernameMock.mockImplementation(async () => {
        currentSession = { user: authenticatedUser }
        return { data: { user: authenticatedUser }, error: null }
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
        await screen.findByRole('heading', { name: '概览' }),
      ).toBeInTheDocument()
    },
  )
})
