import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as LoginFileRoute } from '#/routes/login'

const { getServerSessionMock, signInUsernameMock } = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  signInUsernameMock: vi.fn(),
}))

vi.mock('#/lib/auth-session', () => ({
  getServerSession: getServerSessionMock,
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

beforeEach(() => {
  getServerSessionMock.mockReset()
  signInUsernameMock.mockReset()
  getServerSessionMock.mockResolvedValue(null)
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
    expect(screen.getByText(/Bob/)).toBeInTheDocument()
    expect(screen.getByText(/bob@example\.com/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })
})
