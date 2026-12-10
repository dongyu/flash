import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as LoginFileRoute } from '#/routes/login'

const {
  getServerSessionMock,
  getSidebarDefaultOpenMock,
  signOutMock,
  signInUsernameMock,
} = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  getSidebarDefaultOpenMock: vi.fn(),
  signOutMock: vi.fn(),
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
    signOut: signOutMock,
    signIn: {
      username: signInUsernameMock,
    },
  },
}))

const originalInnerWidth = window.innerWidth
const originalMatchMedia = window.matchMedia
const originalImage = window.Image

function setupViewport(width: number) {
  let changeListener: (() => void) | undefined

  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })

  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: width < 768,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: (_event: string, listener: () => void) => {
      changeListener = listener
    },
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))

  return {
    triggerResize(nextWidth: number) {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: nextWidth,
      })
      changeListener?.()
    },
  }
}

function createSidebarTestRouter(initialEntry = '/') {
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

const authenticatedUser = {
  id: 'user-1',
  name: 'Alice Chen',
  email: 'alice@example.com',
  image: null as string | null,
}

beforeEach(() => {
  setupViewport(1024)
  document.cookie = 'sidebar_state=; path=/; max-age=0'
  getServerSessionMock.mockReset()
  getSidebarDefaultOpenMock.mockReset()
  signOutMock.mockReset()
  signInUsernameMock.mockReset()
  getServerSessionMock.mockResolvedValue({ user: authenticatedUser })
  getSidebarDefaultOpenMock.mockResolvedValue(true)
  signOutMock.mockResolvedValue({ data: null, error: null })
})

afterEach(() => {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: originalInnerWidth,
  })
  window.matchMedia = originalMatchMedia
  window.Image = originalImage
})

describe('authenticated sidebar-07 layout', () => {
  it('honors SSR defaultOpen=false from sidebar_state loader without initial flicker', async () => {
    getSidebarDefaultOpenMock.mockResolvedValue(false)

    const router = createSidebarTestRouter('/')
    const { container } = render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()

    const sidebar = container.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-state', 'collapsed')
    expect(sidebar).toHaveAttribute('data-collapsible', 'icon')

    const header = container.querySelector('header')
    expect(header).toHaveClass(
      'h-16',
      'group-has-data-[collapsible=icon]/sidebar-wrapper:h-12',
    )
  })

  it('renders Flash brand link to / and toggles sidebar state + cookie on desktop trigger click', async () => {
    const user = userEvent.setup()
    const router = createSidebarTestRouter('/')
    const { container } = render(<RouterProvider router={router} />)

    const brandLink = await screen.findByRole('link', { name: 'Flash' })
    expect(brandLink).toHaveAttribute('href', '/')

    const sidebar = container.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-state', 'expanded')

    const header = container.querySelector('header')
    expect(header).toBeInTheDocument()
    const trigger = within(header!).getByRole('button', {
      name: 'Toggle Sidebar',
    })
    await user.click(trigger)

    expect(sidebar).toHaveAttribute('data-state', 'collapsed')
    expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    expect(document.cookie).toContain('sidebar_state=false')

    await user.click(trigger)
    expect(sidebar).toHaveAttribute('data-state', 'expanded')
    expect(document.cookie).toContain('sidebar_state=true')
  })

  it('opens mobile drawer sheet when Toggle Sidebar is clicked on mobile viewport', async () => {
    setupViewport(375)
    const user = userEvent.setup()
    const router = createSidebarTestRouter('/')
    render(<RouterProvider router={router} />)

    const trigger = await screen.findByRole('button', {
      name: 'Toggle Sidebar',
    })
    await user.click(trigger)

    await waitFor(() => {
      const mobileSidebar = document.querySelector(
        '[data-slot="sidebar"][data-mobile="true"]',
      )
      expect(mobileSidebar).toBeInTheDocument()
    })
  })

  it('toggles desktop sidebar with Ctrl+B shortcut', async () => {
    const user = userEvent.setup()
    const router = createSidebarTestRouter('/')
    const { container } = render(<RouterProvider router={router} />)

    await screen.findByRole('link', { name: 'Flash' })
    const sidebar = container.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-state', 'expanded')

    await user.keyboard('{Control>}b{/Control}')
    expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  })

  it('renders NavUser name, email, initials fallback when image is null, and avatar image when loaded', async () => {
    const router = createSidebarTestRouter('/')
    const { container, unmount } = render(<RouterProvider router={router} />)

    const footer = await waitFor(() => {
      const el = container.querySelector('[data-slot="sidebar-footer"]')
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    expect(within(footer).getByText('Alice Chen')).toBeInTheDocument()
    expect(within(footer).getByText('alice@example.com')).toBeInTheDocument()
    expect(within(footer).getByText('A')).toBeInTheDocument()
    expect(within(footer).queryByRole('img')).not.toBeInTheDocument()

    unmount()

    class MockLoadedImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      complete = true
      naturalWidth = 64
      private currentSrc = ''

      get src() {
        return this.currentSrc
      }

      set src(value: string) {
        this.currentSrc = value
        queueMicrotask(() => {
          this.onload?.()
        })
      }
    }

    window.Image = MockLoadedImage as unknown as typeof Image
    getServerSessionMock.mockResolvedValue({
      user: {
        ...authenticatedUser,
        image: 'https://example.com/alice.png',
      },
    })

    const routerWithAvatar = createSidebarTestRouter('/')
    const view = render(<RouterProvider router={routerWithAvatar} />)

    const avatarImg = await view.findByRole('img', { name: 'Alice Chen' })
    expect(avatarImg).toHaveAttribute('src', 'https://example.com/alice.png')
  })

  it('shows 账户 and 退出登录 in NavUser menu and signs out -> invalidates -> redirects to /login', async () => {
    const user = userEvent.setup()
    let currentSession: { user: typeof authenticatedUser } | null = {
      user: authenticatedUser,
    }
    getServerSessionMock.mockImplementation(async () => currentSession)
    signOutMock.mockImplementation(async () => {
      currentSession = null
      return { data: null, error: null }
    })

    const router = createSidebarTestRouter('/')
    const { container } = render(<RouterProvider router={router} />)

    const footer = await waitFor(() => {
      const el = container.querySelector('[data-slot="sidebar-footer"]')
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    const userMenuTrigger = within(footer).getByRole('button')
    await user.click(userMenuTrigger)

    expect(
      await screen.findByRole('menuitem', { name: '账户' }),
    ).toBeInTheDocument()
    const signOutItem = screen.getByRole('menuitem', { name: '退出登录' })
    await user.click(signOutItem)

    await waitFor(() => {
      expect(signOutMock).toHaveBeenCalledTimes(1)
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(
      await screen.findByRole('heading', { name: '登录 Flash' }),
    ).toBeInTheDocument()
  })
})
