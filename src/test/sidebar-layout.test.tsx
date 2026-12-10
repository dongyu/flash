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
import { Route as AccountSettingsFileRoute } from '#/routes/_authenticated/settings/account'
import {
  Route as UsersManagementFileRoute,
  ensureUsersManageAccess,
  loadUsersRouteData,
} from '#/routes/_authenticated/settings/users'
import { Route as LoginFileRoute } from '#/routes/login'
import { buildBreadcrumbTrail } from '#/lib/breadcrumbs'
import { ALL_PERMISSIONS, PERMISSIONS } from '#/lib/permissions'

const {
  getServerSessionMock,
  getSidebarDefaultOpenMock,
  signOutMock,
  signInUsernameMock,
  listUsersFnMock,
  listAvailableRolesFnMock,
} = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  getSidebarDefaultOpenMock: vi.fn(),
  signOutMock: vi.fn(),
  signInUsernameMock: vi.fn(),
  listUsersFnMock: vi.fn(),
  listAvailableRolesFnMock: vi.fn(),
}))

vi.mock('#/lib/auth-session', () => ({
  getServerSession: getServerSessionMock,
}))

vi.mock('#/lib/sidebar-state', () => ({
  getSidebarDefaultOpen: getSidebarDefaultOpenMock,
}))

vi.mock('#/lib/user-management', () => ({
  listUsersFn: listUsersFnMock,
  listAvailableRolesFn: listAvailableRolesFnMock,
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
    staticData: HomeOverviewFileRoute.options.staticData,
    component: HomeOverviewFileRoute.options.component,
  })

  const accountRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/settings/account',
    staticData: AccountSettingsFileRoute.options.staticData,
    component: AccountSettingsFileRoute.options.component,
  })

  const usersRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/settings/users',
    staticData: UsersManagementFileRoute.options.staticData,
    beforeLoad: ({ context }) => {
      ensureUsersManageAccess(context.user)
    },
    loader: () => loadUsersRouteData(),
    component: UsersManagementFileRoute.options.component,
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
      authenticatedRoute.addChildren([indexRoute, accountRoute, usersRoute]),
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
  username: 'alice',
  phone: null as string | null,
  status: 'active' as const,
  role: { id: 'role_user', code: 'user', name: '普通用户' },
  permissions: [PERMISSIONS.ACCOUNT_MANAGE],
}

const adminAuthenticatedUser = {
  ...authenticatedUser,
  id: 'admin-1',
  name: 'Admin User',
  email: 'admin@flash.local',
  username: 'admin',
  role: { id: 'role_admin', code: 'admin', name: '管理员' },
  permissions: ALL_PERMISSIONS,
}

beforeEach(() => {
  setupViewport(1024)
  document.cookie = 'sidebar_state=; path=/; max-age=0'
  getServerSessionMock.mockReset()
  getSidebarDefaultOpenMock.mockReset()
  signOutMock.mockReset()
  signInUsernameMock.mockReset()
  listUsersFnMock.mockReset()
  listAvailableRolesFnMock.mockReset()
  getServerSessionMock.mockResolvedValue({ user: authenticatedUser })
  getSidebarDefaultOpenMock.mockResolvedValue(true)
  signOutMock.mockResolvedValue({ data: null, error: null })
  listUsersFnMock.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 0,
  })
  listAvailableRolesFnMock.mockResolvedValue([
    {
      id: 'role_admin',
      code: 'admin',
      name: '管理员',
      description: '系统管理员',
      isSystem: true,
    },
    {
      id: 'role_user',
      code: 'user',
      name: '普通用户',
      description: '普通用户',
      isSystem: true,
    },
  ])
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
      expect(router.state.location.search).toEqual({})
    })
    expect(
      await screen.findByRole('heading', { name: '登录 Flash' }),
    ).toBeInTheDocument()
  })

  it('does not redirect to /login and surfaces an error when signOut fails or rejects, and guards concurrent clicks', async () => {
    const user = userEvent.setup()
    signOutMock
      .mockResolvedValueOnce({
        data: null,
        error: { message: 'Failed to sign out' },
      })
      .mockRejectedValueOnce(new Error('Network error'))

    const router = createSidebarTestRouter('/')
    const { container } = render(<RouterProvider router={router} />)

    const footer = await waitFor(() => {
      const el = container.querySelector('[data-slot="sidebar-footer"]')
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    await user.click(within(footer).getByRole('button'))
    await user.click(await screen.findByRole('menuitem', { name: '退出登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '退出登录失败，请稍后重试',
    )
    expect(router.state.location.pathname).toBe('/')

    await user.click(within(footer).getByRole('button'))
    await user.click(await screen.findByRole('menuitem', { name: '退出登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '退出登录失败，请稍后重试',
    )
    expect(router.state.location.pathname).toBe('/')

    let resolveSignOut: (value: { data: null; error: null }) => void
    signOutMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSignOut = resolve
        }),
    )

    await user.click(within(footer).getByRole('button'))
    const pendingSignOutItem = await screen.findByRole('menuitem', {
      name: '退出登录',
    })
    await user.click(pendingSignOutItem)
    expect(signOutMock).toHaveBeenCalledTimes(3)

    await user.click(within(footer).getByRole('button'))
    const disabledSignOutItem = await screen.findByRole('menuitem', {
      name: '退出登录',
    })
    expect(disabledSignOutItem).toHaveAttribute('aria-disabled', 'true')
    await user.click(disabledSignOutItem)
    expect(signOutMock).toHaveBeenCalledTimes(3)

    resolveSignOut!({ data: null, error: null })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
  })

  it('closes mobile drawer sheet after clicking navigation links in NavMain, AppSidebar brand, and NavUser', async () => {
    setupViewport(375)
    const user = userEvent.setup()
    const router = createSidebarTestRouter('/')
    render(<RouterProvider router={router} />)

    const trigger = await screen.findByRole('button', {
      name: 'Toggle Sidebar',
    })
    await user.click(trigger)

    const mobileSidebar = await waitFor(() => {
      const el = document.querySelector(
        '[data-slot="sidebar"][data-mobile="true"]',
      )
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    await user.click(
      within(mobileSidebar).getByRole('button', { name: '设置' }),
    )
    await user.click(within(mobileSidebar).getByRole('link', { name: '账户' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/settings/account')
      expect(
        document.querySelector('[data-slot="sidebar"][data-mobile="true"]'),
      ).not.toBeInTheDocument()
    })

    await user.click(trigger)
    const reopenedForBrand = await waitFor(() => {
      const el = document.querySelector(
        '[data-slot="sidebar"][data-mobile="true"]',
      )
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    await user.click(
      within(reopenedForBrand).getByRole('link', { name: 'Flash' }),
    )

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
      expect(
        document.querySelector('[data-slot="sidebar"][data-mobile="true"]'),
      ).not.toBeInTheDocument()
    })

    await user.click(trigger)
    const reopenedForNavUser = await waitFor(() => {
      const el = document.querySelector(
        '[data-slot="sidebar"][data-mobile="true"]',
      )
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    const mobileFooter = reopenedForNavUser.querySelector(
      '[data-slot="sidebar-footer"]',
    ) as HTMLElement
    await user.click(within(mobileFooter).getByRole('button'))
    await user.click(await screen.findByRole('menuitem', { name: '账户' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/settings/account')
      expect(
        document.querySelector('[data-slot="sidebar"][data-mobile="true"]'),
      ).not.toBeInTheDocument()
    })
  })

  it('protects /settings/account behind _authenticated and renders account settings placeholder when signed in', async () => {
    getServerSessionMock.mockResolvedValue(null)
    const unauthRouter = createSidebarTestRouter('/settings/account')
    const { unmount } = render(<RouterProvider router={unauthRouter} />)

    await waitFor(() => {
      expect(unauthRouter.state.location.pathname).toBe('/login')
    })
    expect(unauthRouter.state.location.search).toEqual({
      redirect: '/settings/account',
    })
    unmount()

    getServerSessionMock.mockResolvedValue({ user: authenticatedUser })
    const authRouter = createSidebarTestRouter('/settings/account')
    render(<RouterProvider router={authRouter} />)

    expect(
      await screen.findByRole('heading', { name: '账户设置' }),
    ).toBeInTheDocument()
    expect(authRouter.state.location.pathname).toBe('/settings/account')
  })

  it('navigates between 概览 and 设置 -> 账户 via NavMain links and updates active/expanded state', async () => {
    const user = userEvent.setup()
    const router = createSidebarTestRouter('/')
    const { container } = render(<RouterProvider router={router} />)

    const sidebarContent = await waitFor(() => {
      const el = container.querySelector('[data-slot="sidebar-content"]')
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    const overviewLink = within(sidebarContent).getByRole('link', {
      name: '概览',
    })
    expect(overviewLink).toHaveAttribute('href', '/')
    expect(overviewLink).toHaveAttribute('data-active')

    const settingsTrigger = within(sidebarContent).getByRole('button', {
      name: '设置',
    })
    expect(settingsTrigger).toHaveAttribute('aria-expanded', 'false')
    expect(
      within(sidebarContent).queryByRole('link', { name: '账户' }),
    ).not.toBeInTheDocument()

    await user.click(settingsTrigger)
    expect(settingsTrigger).toHaveAttribute('aria-expanded', 'true')

    const accountLink = within(sidebarContent).getByRole('link', {
      name: '账户',
    })
    expect(accountLink).toHaveAttribute('href', '/settings/account')
    expect(accountLink).not.toHaveAttribute('data-active')

    await user.click(accountLink)

    expect(
      await screen.findByRole('heading', { name: '账户设置' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/settings/account')
    expect(
      within(sidebarContent).getByRole('link', { name: '账户' }),
    ).toHaveAttribute('data-active')
    expect(overviewLink).not.toHaveAttribute('data-active')
  })

  it('auto-expands 设置 group and highlights 账户 when visiting /settings/account directly', async () => {
    const user = userEvent.setup()
    const router = createSidebarTestRouter('/settings/account')
    const { container } = render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: '账户设置' }),
    ).toBeInTheDocument()

    const sidebarContent = container.querySelector(
      '[data-slot="sidebar-content"]',
    ) as HTMLElement

    const settingsTrigger = within(sidebarContent).getByRole('button', {
      name: '设置',
    })
    expect(settingsTrigger).toHaveAttribute('aria-expanded', 'true')
    expect(settingsTrigger).toHaveAttribute('data-active')

    const accountLink = within(sidebarContent).getByRole('link', {
      name: '账户',
    })
    expect(accountLink).toHaveAttribute('data-active')

    const overviewLink = within(sidebarContent).getByRole('link', {
      name: '概览',
    })
    expect(overviewLink).not.toHaveAttribute('data-active')

    await user.click(overviewLink)

    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(overviewLink).toHaveAttribute('data-active')
    expect(
      within(sidebarContent).queryByRole('link', { name: '账户' }),
    ).not.toHaveAttribute('data-active')
  })

  it('navigates to /settings/account when clicking 账户 in NavUser menu and auto-expands 设置 group', async () => {
    const user = userEvent.setup()
    const router = createSidebarTestRouter('/')
    const { container } = render(<RouterProvider router={router} />)

    const footer = await waitFor(() => {
      const el = container.querySelector('[data-slot="sidebar-footer"]')
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    const sidebarContent = container.querySelector(
      '[data-slot="sidebar-content"]',
    ) as HTMLElement
    expect(
      within(sidebarContent).getByRole('button', { name: '设置' }),
    ).toHaveAttribute('aria-expanded', 'false')

    await user.click(within(footer).getByRole('button'))
    const accountMenuItem = await screen.findByRole('menuitem', {
      name: '账户',
    })
    await user.click(accountMenuItem)

    expect(
      await screen.findByRole('heading', { name: '账户设置' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/settings/account')
    expect(
      within(sidebarContent).getByRole('button', { name: '设置' }),
    ).toHaveAttribute('aria-expanded', 'true')
    expect(
      within(sidebarContent).getByRole('link', { name: '账户' }),
    ).toHaveAttribute('data-active')
  })

  it('renders route-driven Chinese breadcrumbs in header without dead links for non-routable parent groups', async () => {
    const user = userEvent.setup()
    const router = createSidebarTestRouter('/')
    const { container } = render(<RouterProvider router={router} />)

    const breadcrumb = await screen.findByRole('navigation', {
      name: 'breadcrumb',
    })
    expect(within(breadcrumb).getByText('概览')).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(breadcrumb.querySelectorAll('a')).toHaveLength(0)

    const sidebarContent = container.querySelector(
      '[data-slot="sidebar-content"]',
    ) as HTMLElement
    await user.click(
      within(sidebarContent).getByRole('button', { name: '设置' }),
    )
    await user.click(within(sidebarContent).getByRole('link', { name: '账户' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/settings/account')
    })

    expect(within(breadcrumb).getByText('设置')).toBeInTheDocument()
    expect(
      within(breadcrumb).queryByRole('link', { name: '设置' }),
    ).not.toBeInTheDocument()
    expect(within(breadcrumb).getByText('账户')).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(breadcrumb.querySelectorAll('a')).toHaveLength(0)

    await user.click(within(sidebarContent).getByRole('link', { name: '概览' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })

    expect(within(breadcrumb).getByText('概览')).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(breadcrumb).queryByText('设置')).not.toBeInTheDocument()
    expect(within(breadcrumb).queryByText('账户')).not.toBeInTheDocument()
  })

  it('hides 用户管理 from non-admin users and allows admin users to navigate to /settings/users with 设置 / 用户管理 breadcrumb', async () => {
    const user = userEvent.setup()
    const nonAdminRouter = createSidebarTestRouter('/')
    const nonAdminView = render(<RouterProvider router={nonAdminRouter} />)

    const nonAdminSidebar = await waitFor(() => {
      const el = nonAdminView.container.querySelector(
        '[data-slot="sidebar-content"]',
      )
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    await user.click(
      within(nonAdminSidebar).getByRole('button', { name: '设置' }),
    )
    expect(
      within(nonAdminSidebar).getByRole('link', { name: '账户' }),
    ).toBeInTheDocument()
    expect(
      within(nonAdminSidebar).queryByRole('link', { name: '用户管理' }),
    ).not.toBeInTheDocument()

    nonAdminView.unmount()

    getServerSessionMock.mockResolvedValue({ user: adminAuthenticatedUser })
    const adminRouter = createSidebarTestRouter('/')
    const adminView = render(<RouterProvider router={adminRouter} />)

    const adminSidebar = await waitFor(() => {
      const el = adminView.container.querySelector(
        '[data-slot="sidebar-content"]',
      )
      expect(el).toBeInTheDocument()
      return el as HTMLElement
    })

    await user.click(within(adminSidebar).getByRole('button', { name: '设置' }))
    const usersLink = within(adminSidebar).getByRole('link', {
      name: '用户管理',
    })
    expect(usersLink).toHaveAttribute('href', '/settings/users')

    await user.click(usersLink)

    expect(
      await screen.findByRole('heading', { name: '用户管理' }),
    ).toBeInTheDocument()
    expect(adminRouter.state.location.pathname).toBe('/settings/users')

    const breadcrumb = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(breadcrumb).getByText('设置')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('用户管理')).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(
      within(adminSidebar).getByRole('link', { name: '用户管理' }),
    ).toHaveAttribute('data-active')
  })

  it('does not implicitly generate links for string breadcrumbs on non-leaf routes', () => {
    const trail = buildBreadcrumbTrail([
      { staticData: { breadcrumb: '设置' } },
      {
        staticData: {
          breadcrumb: [{ label: '安全', to: '/' }, { label: '账户' }],
        },
      },
    ])

    expect(trail).toEqual([
      { label: '设置' },
      { label: '安全', to: '/' },
      { label: '账户' },
    ])
  })
})
