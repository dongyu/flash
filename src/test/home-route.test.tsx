import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as LoginFileRoute } from '#/routes/login'

const { getServerSessionMock, getSidebarDefaultOpenMock, signInUsernameMock } =
  vi.hoisted(() => ({
    getServerSessionMock: vi.fn(),
    getSidebarDefaultOpenMock: vi.fn(),
    signInUsernameMock: vi.fn(),
  }))

vi.mock('#/lib/auth-session', () => ({
  getServerSession: getServerSessionMock,
}))

vi.mock('#/lib/sidebar-state', () => ({
  getSidebarDefaultOpen: getSidebarDefaultOpenMock,
}))

vi.mock('#/lib/auth-client', () => ({
  authClient: {
    signIn: {
      username: signInUsernameMock,
    },
  },
}))

function createHomeTestRouter(initialEntry = '/') {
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

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: LoginFileRoute.options.validateSearch,
    beforeLoad: LoginFileRoute.options.beforeLoad,
    component: LoginFileRoute.options.component,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([
      authenticatedRoute.addChildren([indexRoute]),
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
  getServerSessionMock.mockReset()
  getSidebarDefaultOpenMock.mockReset()
  signInUsernameMock.mockReset()
  getServerSessionMock.mockResolvedValue(null)
  getSidebarDefaultOpenMock.mockResolvedValue(true)
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
})

describe('/ protected home route', () => {
  it('redirects unauthenticated visitors from / to /login with redirect=/', async () => {
    const router = createHomeTestRouter('/')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toEqual({ redirect: '/' })
    expect(
      await screen.findByRole('heading', { name: '登录 Flash' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: '概览' }),
    ).not.toBeInTheDocument()
  })

  it('renders protected overview with user context when authenticated', async () => {
    getServerSessionMock.mockResolvedValue({
      user: {
        id: 'user-1',
        name: 'Bob',
        email: 'bob@example.com',
        image: 'https://example.com/bob.png',
      },
    })

    const router = createHomeTestRouter('/')
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/欢迎回来，Bob（bob@example\.com）/),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('passes username, phone, status, role, and permissions through _authenticated route context', async () => {
    getServerSessionMock.mockResolvedValue({
      user: {
        id: 'user-2',
        name: 'Alice Admin',
        email: 'alice@flash.local',
        image: null,
        username: 'alice',
        phone: '13800138000',
        status: 'active',
        role: { id: 'role_admin', code: 'admin', name: '管理员' },
        permissions: ['account:manage', 'user:read', 'user:manage'],
      },
    })

    let observedUser: unknown
    const rootRoute = createRootRoute({ component: () => <Outlet /> })
    const authenticatedRoute = createRoute({
      getParentRoute: () => rootRoute,
      id: '_authenticated',
      beforeLoad: AuthenticatedFileRoute.options.beforeLoad,
      loader: AuthenticatedFileRoute.options.loader,
      component: AuthenticatedFileRoute.options.component,
    })
    const probeRoute = createRoute({
      getParentRoute: () => authenticatedRoute,
      path: '/',
      component: function ProbePage() {
        observedUser = authenticatedRoute.useRouteContext().user
        return <h1>Probe</h1>
      },
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([
        authenticatedRoute.addChildren([probeRoute]),
      ]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })

    render(<RouterProvider router={router} />)
    expect(
      await screen.findByRole('heading', { name: 'Probe' }),
    ).toBeInTheDocument()
    expect(observedUser).toEqual({
      id: 'user-2',
      name: 'Alice Admin',
      email: 'alice@flash.local',
      image: null,
      username: 'alice',
      phone: '13800138000',
      status: 'active',
      role: { id: 'role_admin', code: 'admin', name: '管理员' },
      permissions: ['account:manage', 'user:read', 'user:manage'],
    })
  })
})
