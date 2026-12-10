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

import { ALL_PERMISSIONS, PERMISSIONS } from '#/lib/permissions'
import type {
  AvailableRoleOption,
  ListUsersResult,
  UserListItem,
} from '#/lib/user-management'
import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as AccountSettingsFileRoute } from '#/routes/_authenticated/settings/account'
import {
  Route as UsersManagementFileRoute,
  ensureUsersManageAccess,
  loadUsersRouteData,
} from '#/routes/_authenticated/settings/users'
import { Route as LoginFileRoute } from '#/routes/login'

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

vi.mock('#/lib/auth-client', () => ({
  authClient: {
    signOut: signOutMock,
    signIn: {
      username: signInUsernameMock,
    },
  },
}))

vi.mock('#/lib/user-management', () => ({
  listUsersFn: listUsersFnMock,
  listAvailableRolesFn: listAvailableRolesFnMock,
}))

const originalMatchMedia = window.matchMedia
const originalImage = window.Image

function createUsersTestRouter(initialEntry = '/settings/users') {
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

const adminSessionUser = {
  id: 'admin-1',
  name: 'System Admin',
  email: 'admin@flash.local',
  image: null,
  username: 'admin',
  phone: '13800138000',
  status: 'active' as const,
  role: { id: 'role_admin', code: 'admin', name: '管理员' },
  permissions: ALL_PERMISSIONS,
}

const memberSessionUser = {
  id: 'member-1',
  name: 'Normal Member',
  email: 'member@flash.local',
  image: null,
  username: 'member',
  phone: null,
  status: 'active' as const,
  role: { id: 'role_user', code: 'user', name: '普通用户' },
  permissions: [PERMISSIONS.ACCOUNT_MANAGE],
}

const availableRoles: Array<AvailableRoleOption> = [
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
]

const sampleUsers: Array<UserListItem> = [
  {
    id: 'u-1',
    username: 'demo',
    name: 'Demo Admin',
    email: 'demo@flash.local',
    phone: '13800138000',
    image: 'https://example.com/demo.png',
    status: 'active',
    role: { id: 'role_admin', code: 'admin', name: '管理员' },
    createdAt: '2026-01-05T08:30:00.000Z',
  },
  {
    id: 'u-2',
    username: 'bob',
    name: 'Bob Zhang',
    email: 'bob@flash.local',
    phone: null,
    image: null,
    status: 'disabled',
    role: { id: 'role_user', code: 'user', name: '普通用户' },
    createdAt: '2026-01-04T09:15:00.000Z',
  },
]

function makeUsersResponse(
  items: Array<UserListItem>,
  overrides: Partial<ListUsersResult> = {},
): ListUsersResult {
  return {
    items,
    total: items.length,
    page: 1,
    pageSize: 10,
    totalPages: items.length === 0 ? 0 : 1,
    ...overrides,
  }
}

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

  getServerSessionMock.mockReset()
  getSidebarDefaultOpenMock.mockReset()
  signOutMock.mockReset()
  signInUsernameMock.mockReset()
  listUsersFnMock.mockReset()
  listAvailableRolesFnMock.mockReset()

  getServerSessionMock.mockResolvedValue({ user: adminSessionUser })
  getSidebarDefaultOpenMock.mockResolvedValue(true)
  signOutMock.mockResolvedValue({ data: null, error: null })
  listAvailableRolesFnMock.mockResolvedValue(availableRoles)
  listUsersFnMock.mockResolvedValue(makeUsersResponse(sampleUsers))
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
  window.Image = originalImage
})

describe('/settings/users route and user table', () => {
  it('redirects unauthenticated visitors to /login without loading users', async () => {
    getServerSessionMock.mockResolvedValue(null)
    const router = createUsersTestRouter('/settings/users')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toEqual({
      redirect: '/settings/users',
    })
    expect(listUsersFnMock).not.toHaveBeenCalled()
    expect(listAvailableRolesFnMock).not.toHaveBeenCalled()
  })

  it('blocks non-admin users from accessing /settings/users by redirecting safely to /', async () => {
    getServerSessionMock.mockResolvedValue({ user: memberSessionUser })
    const router = createUsersTestRouter('/settings/users')
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: '概览' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(
      screen.queryByRole('heading', { name: '用户管理' }),
    ).not.toBeInTheDocument()
    expect(listUsersFnMock).not.toHaveBeenCalled()
    expect(listAvailableRolesFnMock).not.toHaveBeenCalled()
  })

  it('renders user rows with avatar/initials, username, name, phone fallback, role badge, status badge, and createdAt', async () => {
    const router = createUsersTestRouter('/settings/users')
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: '用户管理' }),
    ).toBeInTheDocument()

    const table = screen.getByRole('table')
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)

    const demoRow = rows[1]
    expect(within(demoRow).getByText('demo')).toBeInTheDocument()
    expect(within(demoRow).getByText('Demo Admin')).toBeInTheDocument()
    expect(within(demoRow).getByText('13800138000')).toBeInTheDocument()
    expect(within(demoRow).getByText('管理员')).toBeInTheDocument()
    expect(within(demoRow).getByText('正常')).toBeInTheDocument()
    expect(
      within(demoRow).getByRole('img', { name: 'Demo Admin' }),
    ).toHaveAttribute('src', 'https://example.com/demo.png')
    expect(within(demoRow).getByText(/2026/)).toBeInTheDocument()

    const bobRow = rows[2]
    expect(within(bobRow).getByText('bob')).toBeInTheDocument()
    expect(within(bobRow).getByText('Bob Zhang')).toBeInTheDocument()
    expect(within(bobRow).getByText('—')).toBeInTheDocument()
    expect(within(bobRow).getByText('普通用户')).toBeInTheDocument()
    expect(within(bobRow).getByText('已禁用')).toBeInTheDocument()
    expect(within(bobRow).getByText('B')).toBeInTheDocument()
  })

  it('supports keyword search, role filtering, pagination, and empty state reset', async () => {
    const user = userEvent.setup()

    listUsersFnMock
      .mockResolvedValueOnce(
        makeUsersResponse(sampleUsers, { total: 15, page: 1, totalPages: 2 }),
      )
      .mockResolvedValueOnce(
        makeUsersResponse([sampleUsers[1]], {
          total: 1,
          page: 1,
          totalPages: 1,
        }),
      )
      .mockResolvedValueOnce(
        makeUsersResponse([sampleUsers[0]], {
          total: 15,
          page: 1,
          totalPages: 2,
        }),
      )
      .mockResolvedValueOnce(
        makeUsersResponse([sampleUsers[1]], {
          total: 15,
          page: 2,
          totalPages: 2,
        }),
      )
      .mockResolvedValueOnce(
        makeUsersResponse([sampleUsers[0]], {
          total: 15,
          page: 1,
          totalPages: 2,
        }),
      )
      .mockResolvedValueOnce(
        makeUsersResponse([], {
          total: 0,
          page: 1,
          totalPages: 0,
        }),
      )
      .mockResolvedValueOnce(
        makeUsersResponse(sampleUsers, { total: 15, page: 1, totalPages: 2 }),
      )

    const router = createUsersTestRouter('/settings/users')
    render(<RouterProvider router={router} />)

    await screen.findByRole('table')

    const searchInput = screen.getByPlaceholderText('搜索账号、昵称或手机号')
    await user.type(searchInput, 'bob')
    await user.click(screen.getByRole('button', { name: '搜索' }))

    await waitFor(() => {
      expect(listUsersFnMock).toHaveBeenLastCalledWith({
        data: {
          search: 'bob',
          roleId: undefined,
          page: 1,
          pageSize: 10,
        },
      })
    })
    expect(screen.getByText('Bob Zhang')).toBeInTheDocument()
    expect(screen.queryByText('Demo Admin')).not.toBeInTheDocument()

    const roleSelect = screen.getByRole('combobox', { name: '角色筛选' })
    await user.click(roleSelect)
    const adminOption = await screen.findByRole('option', { name: '管理员' })
    await user.click(adminOption)

    await waitFor(() => {
      expect(listUsersFnMock).toHaveBeenLastCalledWith({
        data: {
          search: 'bob',
          roleId: 'role_admin',
          page: 1,
          pageSize: 10,
        },
      })
    })
    expect(screen.getByText('Demo Admin')).toBeInTheDocument()

    const nextPageButton = screen.getByRole('button', { name: '下一页' })
    await user.click(nextPageButton)

    await waitFor(() => {
      expect(listUsersFnMock).toHaveBeenLastCalledWith({
        data: {
          search: 'bob',
          roleId: 'role_admin',
          page: 2,
          pageSize: 10,
        },
      })
    })
    expect(screen.getByText('第 2 / 2 页，共 15 条')).toBeInTheDocument()
    expect(nextPageButton).toBeDisabled()
    const prevPageButton = screen.getByRole('button', { name: '上一页' })
    expect(prevPageButton).not.toBeDisabled()

    await user.click(prevPageButton)
    await waitFor(() => {
      expect(listUsersFnMock).toHaveBeenLastCalledWith({
        data: {
          search: 'bob',
          roleId: 'role_admin',
          page: 1,
          pageSize: 10,
        },
      })
    })
    expect(screen.getByText('第 1 / 2 页，共 15 条')).toBeInTheDocument()
    expect(prevPageButton).toBeDisabled()

    await user.clear(searchInput)
    await user.type(searchInput, 'nonexistent')
    await user.click(screen.getByRole('button', { name: '搜索' }))

    expect(await screen.findByText('未找到匹配的用户')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '重置筛选' }))
    await waitFor(() => {
      expect(listUsersFnMock).toHaveBeenLastCalledWith({
        data: {
          search: undefined,
          roleId: undefined,
          page: 1,
          pageSize: 10,
        },
      })
    })
    expect(screen.getByText('Demo Admin')).toBeInTheDocument()
    expect(screen.getByText('Bob Zhang')).toBeInTheDocument()
  })

  it('surfaces an error message when loading users fails during search/filter', async () => {
    const user = userEvent.setup()
    listUsersFnMock
      .mockResolvedValueOnce(makeUsersResponse(sampleUsers))
      .mockRejectedValueOnce(new Error('Network error'))

    const router = createUsersTestRouter('/settings/users')
    render(<RouterProvider router={router} />)

    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: '搜索' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '加载用户列表失败，请稍后重试',
    )
  })
})
