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

const { signInUsernameMock, useSessionMock, signOutMock } = vi.hoisted(() => ({
  signInUsernameMock: vi.fn(),
  useSessionMock: vi.fn(),
  signOutMock: vi.fn(),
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
    component: LoginFileRoute.options.component,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([indexRoute, loginRoute]),
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

beforeEach(() => {
  signInUsernameMock.mockReset()
  useSessionMock.mockReset()
  signOutMock.mockReset()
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
})
