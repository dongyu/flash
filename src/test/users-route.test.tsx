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
  getUsersLoaderDeps,
  loadUsersRouteData,
} from '#/routes/_authenticated/users'
import { parseUsersSearch } from '#/lib/user-validation'
import { Route as LoginFileRoute } from '#/routes/login'

const {
  getServerSessionMock,
  getSidebarDefaultOpenMock,
  signOutMock,
  signInUsernameMock,
  listUsersFnMock,
  listAvailableRolesFnMock,
  createUserFnMock,
  updateUserFnMock,
  resetUserPasswordFnMock,
  setUserStatusFnMock,
  deleteUserFnMock,
} = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  getSidebarDefaultOpenMock: vi.fn(),
  signOutMock: vi.fn(),
  signInUsernameMock: vi.fn(),
  listUsersFnMock: vi.fn(),
  listAvailableRolesFnMock: vi.fn(),
  createUserFnMock: vi.fn(),
  updateUserFnMock: vi.fn(),
  resetUserPasswordFnMock: vi.fn(),
  setUserStatusFnMock: vi.fn(),
  deleteUserFnMock: vi.fn(),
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
  createUserFn: createUserFnMock,
  updateUserFn: updateUserFnMock,
  resetUserPasswordFn: resetUserPasswordFnMock,
  setUserStatusFn: setUserStatusFnMock,
  deleteUserFn: deleteUserFnMock,
}))

const originalMatchMedia = window.matchMedia
const originalImage = window.Image
const originalFetch = globalThis.fetch

function createUsersTestRouter(initialEntry = '/users') {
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
    path: '/users',
    staticData: UsersManagementFileRoute.options.staticData,
    validateSearch: (search: Record<string, unknown>) =>
      parseUsersSearch(search),
    loaderDeps: ({ search }) => getUsersLoaderDeps({ search }),
    beforeLoad: ({ context }) => {
      ensureUsersManageAccess(context.user)
    },
    loader: ({ deps }) => loadUsersRouteData(deps),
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
  createUserFnMock.mockReset()
  updateUserFnMock.mockReset()
  resetUserPasswordFnMock.mockReset()
  setUserStatusFnMock.mockReset()
  deleteUserFnMock.mockReset()

  getServerSessionMock.mockResolvedValue({ user: adminSessionUser })
  getSidebarDefaultOpenMock.mockResolvedValue(true)
  signOutMock.mockResolvedValue({ data: null, error: null })
  listAvailableRolesFnMock.mockResolvedValue(availableRoles)
  listUsersFnMock.mockResolvedValue(makeUsersResponse(sampleUsers))
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
  window.Image = originalImage
  globalThis.fetch = originalFetch
})

describe('/settings/users route and user table', () => {
  it('redirects unauthenticated visitors to /login without loading users', async () => {
    getServerSessionMock.mockResolvedValue(null)
    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toEqual({
      redirect: '/users',
    })
    expect(listUsersFnMock).not.toHaveBeenCalled()
    expect(listAvailableRolesFnMock).not.toHaveBeenCalled()
  })

  it('blocks non-admin users from accessing /settings/users by redirecting safely to /', async () => {
    getServerSessionMock.mockResolvedValue({ user: memberSessionUser })
    const router = createUsersTestRouter('/users')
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
    const router = createUsersTestRouter('/users')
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

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    await screen.findByRole('table')

    const searchInput = screen.getByPlaceholderText('搜索账号、昵称或手机号')
    await user.type(searchInput, 'bob')
    await user.click(screen.getByRole('button', { name: '搜索' }))

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ search: 'bob' })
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
      expect(router.state.location.search).toEqual({
        search: 'bob',
        roleId: 'role_admin',
      })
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
      expect(router.state.location.search).toEqual({
        search: 'bob',
        roleId: 'role_admin',
        page: 2,
      })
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
      expect(router.state.location.search).toEqual({
        search: 'bob',
        roleId: 'role_admin',
      })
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
    expect(router.state.location.search).toEqual({
      search: 'nonexistent',
      roleId: 'role_admin',
    })

    await user.click(screen.getByRole('button', { name: '重置筛选' }))
    await waitFor(() => {
      expect(router.state.location.search).toEqual({})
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

  it('hydrates search form and table from URL query params and validates search length via Zod', async () => {
    const user = userEvent.setup()
    listUsersFnMock.mockResolvedValueOnce(
      makeUsersResponse([sampleUsers[1]], {
        total: 12,
        page: 2,
        totalPages: 2,
      }),
    )

    const router = createUsersTestRouter(
      '/users?search=bob&roleId=role_user&page=2',
    )
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(listUsersFnMock).toHaveBeenCalledWith({
        data: {
          search: 'bob',
          roleId: 'role_user',
          page: 2,
          pageSize: 10,
        },
      })
    })

    const searchInput =
      await screen.findByPlaceholderText('搜索账号、昵称或手机号')
    expect(searchInput).toHaveValue('bob')
    expect(screen.getByText('第 2 / 2 页，共 12 条')).toBeInTheDocument()

    await user.clear(searchInput)
    await user.type(searchInput, 'x'.repeat(101))
    await user.click(screen.getByRole('button', { name: '搜索' }))

    expect(
      await screen.findByText('搜索关键词不能超过 100 个字符'),
    ).toBeInTheDocument()
    expect(listUsersFnMock).toHaveBeenCalledTimes(1)
  })

  it('surfaces an error message when loading users fails during search/filter', async () => {
    const user = userEvent.setup()
    listUsersFnMock
      .mockResolvedValueOnce(makeUsersResponse(sampleUsers))
      .mockRejectedValueOnce(new Error('Network error'))

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: '搜索' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '加载用户列表失败，请稍后重试',
    )
  })

  it('validates and submits the create user dialog with avatar upload and refreshes the user list', async () => {
    const user = userEvent.setup()
    const createdUser: UserListItem = {
      id: 'u-3',
      username: 'new.user',
      name: 'new.user',
      email: 'new.user@flash.local',
      phone: '13900139000',
      image: '/api/files/avatars/new-user.png',
      status: 'active',
      role: { id: 'role_admin', code: 'admin', name: '管理员' },
      createdAt: '2026-01-06T10:00:00.000Z',
    }

    listUsersFnMock
      .mockResolvedValueOnce(makeUsersResponse(sampleUsers))
      .mockResolvedValueOnce(makeUsersResponse([createdUser, ...sampleUsers]))
    createUserFnMock.mockResolvedValue(createdUser)

    globalThis.fetch = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          key: 'avatars/new-user.png',
          url: '/api/files/avatars/new-user.png',
          visibility: 'public',
        },
        { status: 201 },
      ),
    )

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: '新建用户' }))

    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('heading', { name: '新建用户' }),
    ).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: '创建用户' }))
    expect(await within(dialog).findByText('请输入账号')).toBeInTheDocument()
    expect(within(dialog).getByText('请输入密码')).toBeInTheDocument()
    expect(within(dialog).getByText('请再次输入密码')).toBeInTheDocument()
    expect(createUserFnMock).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('账号'), 'new.user')
    await user.type(within(dialog).getByLabelText('密码'), 'Password123')
    await user.type(within(dialog).getByLabelText('确认密码'), 'Mismatch123')
    await user.type(within(dialog).getByLabelText('手机号'), '12345')
    await user.click(within(dialog).getByRole('button', { name: '创建用户' }))

    expect(
      await within(dialog).findByText('两次输入的密码不一致'),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText('请输入有效的中国大陆手机号'),
    ).toBeInTheDocument()
    expect(createUserFnMock).not.toHaveBeenCalled()

    await user.clear(within(dialog).getByLabelText('确认密码'))
    await user.type(within(dialog).getByLabelText('确认密码'), 'Password123')
    await user.clear(within(dialog).getByLabelText('手机号'))
    await user.type(within(dialog).getByLabelText('手机号'), '13900139000')

    const avatarFile = new File(['png'], 'avatar.png', { type: 'image/png' })
    await user.upload(within(dialog).getByLabelText('选择头像文件'), avatarFile)
    expect(
      await within(dialog).findByRole('img', { name: 'new.user' }),
    ).toHaveAttribute('src', '/api/files/avatars/new-user.png')

    const roleCombobox = within(dialog).getByRole('combobox', { name: '角色' })
    await user.click(roleCombobox)
    const adminOption = await screen.findByRole('option', { name: '管理员' })
    await user.click(adminOption)

    await user.click(within(dialog).getByRole('button', { name: '创建用户' }))

    await waitFor(() => {
      expect(createUserFnMock).toHaveBeenCalledWith({
        data: {
          username: 'new.user',
          password: 'Password123',
          name: null,
          phone: '13900139000',
          roleId: 'role_admin',
          image: '/api/files/avatars/new-user.png',
        },
      })
    })

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    expect(await screen.findAllByText('new.user')).toHaveLength(2)
    expect(screen.getByText('13900139000')).toBeInTheDocument()
  })

  it('surfaces server error in create user dialog without closing', async () => {
    const user = userEvent.setup()
    createUserFnMock.mockRejectedValue(new Error('该账号已存在'))

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: '新建用户' }))

    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('账号'), 'demo')
    await user.type(within(dialog).getByLabelText('密码'), 'Password123')
    await user.type(within(dialog).getByLabelText('确认密码'), 'Password123')
    await user.click(within(dialog).getByRole('button', { name: '创建用户' }))

    expect(await within(dialog).findByText('该账号已存在')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('opens edit user dialog with read-only username, clears phone/avatar, updates role, and refreshes list', async () => {
    const user = userEvent.setup()
    const updatedDemo: UserListItem = {
      ...sampleUsers[0],
      name: 'Demo Renamed',
      phone: null,
      image: null,
      role: { id: 'role_user', code: 'user', name: '普通用户' },
    }

    listUsersFnMock
      .mockResolvedValueOnce(makeUsersResponse(sampleUsers))
      .mockResolvedValueOnce(makeUsersResponse([updatedDemo, sampleUsers[1]]))
    updateUserFnMock.mockResolvedValue(updatedDemo)

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    const table = await screen.findByRole('table')
    const rows = within(table).getAllByRole('row')
    const demoRow = rows[1]

    await user.click(within(demoRow).getByRole('button', { name: '编辑' }))

    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('heading', { name: '编辑用户' }),
    ).toBeInTheDocument()

    const usernameInput = within(dialog).getByLabelText('账号')
    expect(usernameInput).toHaveValue('demo')
    expect(usernameInput).toBeDisabled()

    const nameInput = within(dialog).getByLabelText('昵称')
    expect(nameInput).toHaveValue('Demo Admin')
    await user.clear(nameInput)
    await user.type(nameInput, 'Demo Renamed')

    const phoneInput = within(dialog).getByLabelText('手机号')
    expect(phoneInput).toHaveValue('13800138000')
    await user.clear(phoneInput)

    await user.click(within(dialog).getByRole('button', { name: '清除头像' }))

    const roleCombobox = within(dialog).getByRole('combobox', { name: '角色' })
    await user.click(roleCombobox)
    const userOption = await screen.findByRole('option', { name: '普通用户' })
    await user.click(userOption)

    await user.click(within(dialog).getByRole('button', { name: '保存修改' }))

    await waitFor(() => {
      expect(updateUserFnMock).toHaveBeenCalledWith({
        data: {
          id: 'u-1',
          name: 'Demo Renamed',
          phone: null,
          roleId: 'role_user',
          image: null,
        },
      })
    })

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    expect(await screen.findByText('Demo Renamed')).toBeInTheDocument()
  })

  it('surfaces server error in edit user dialog without closing', async () => {
    const user = userEvent.setup()
    updateUserFnMock.mockRejectedValue(
      new Error('系统至少需要保留一名活跃管理员'),
    )

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    const table = await screen.findByRole('table')
    const demoRow = within(table).getAllByRole('row')[1]
    await user.click(within(demoRow).getByRole('button', { name: '编辑' }))

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: '保存修改' }))

    expect(
      await within(dialog).findByText('系统至少需要保留一名活跃管理员'),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('validates and submits the reset password dialog and surfaces server errors', async () => {
    const user = userEvent.setup()
    listUsersFnMock
      .mockResolvedValueOnce(makeUsersResponse(sampleUsers))
      .mockResolvedValueOnce(makeUsersResponse(sampleUsers))
    resetUserPasswordFnMock
      .mockRejectedValueOnce(new Error('密码重置服务暂不可用'))
      .mockResolvedValueOnce({ reset: true })

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    const table = await screen.findByRole('table')
    const bobRow = within(table).getAllByRole('row')[2]
    await user.click(within(bobRow).getByRole('button', { name: '重置密码' }))

    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('heading', { name: '重置密码' }),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/bob/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: '确认重置' }))
    expect(await within(dialog).findByText('请输入密码')).toBeInTheDocument()
    expect(within(dialog).getByText('请再次输入密码')).toBeInTheDocument()
    expect(resetUserPasswordFnMock).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('新密码'), 'short')
    await user.type(within(dialog).getByLabelText('确认新密码'), 'mismatch')
    await user.click(within(dialog).getByRole('button', { name: '确认重置' }))
    expect(
      await within(dialog).findByText('密码长度至少为 8 个字符'),
    ).toBeInTheDocument()
    expect(within(dialog).getByText('两次输入的密码不一致')).toBeInTheDocument()
    expect(resetUserPasswordFnMock).not.toHaveBeenCalled()

    await user.clear(within(dialog).getByLabelText('新密码'))
    await user.type(within(dialog).getByLabelText('新密码'), 'NewPassword123')
    await user.clear(within(dialog).getByLabelText('确认新密码'))
    await user.type(
      within(dialog).getByLabelText('确认新密码'),
      'NewPassword123',
    )
    await user.click(within(dialog).getByRole('button', { name: '确认重置' }))

    expect(
      await within(dialog).findByText('密码重置服务暂不可用'),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: '确认重置' }))

    await waitFor(() => {
      expect(resetUserPasswordFnMock).toHaveBeenLastCalledWith({
        data: {
          id: 'u-2',
          password: 'NewPassword123',
        },
      })
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(listUsersFnMock).toHaveBeenCalledTimes(2)
  })

  it('requires AlertDialog confirmation before toggling user status, surfaces guardrail errors, and refreshes list', async () => {
    const user = userEvent.setup()
    const enabledBob: UserListItem = { ...sampleUsers[1], status: 'active' }

    listUsersFnMock
      .mockResolvedValueOnce(makeUsersResponse(sampleUsers))
      .mockResolvedValueOnce(makeUsersResponse([sampleUsers[0], enabledBob]))
    setUserStatusFnMock
      .mockRejectedValueOnce(new Error('系统至少需要保留一名活跃管理员'))
      .mockResolvedValueOnce(enabledBob)

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    const table = await screen.findByRole('table')
    const demoRow = within(table).getAllByRole('row')[1]

    await user.click(within(demoRow).getByRole('button', { name: '禁用' }))

    const cancelDialog = await screen.findByRole('alertdialog')
    expect(within(cancelDialog).getByText(/Demo Admin/)).toBeInTheDocument()
    await user.click(within(cancelDialog).getByRole('button', { name: '取消' }))
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(setUserStatusFnMock).not.toHaveBeenCalled()

    await user.click(within(demoRow).getByRole('button', { name: '禁用' }))
    const blockedDialog = await screen.findByRole('alertdialog')
    await user.click(
      within(blockedDialog).getByRole('button', { name: '确认禁用' }),
    )

    expect(
      await within(blockedDialog).findByText('系统至少需要保留一名活跃管理员'),
    ).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(setUserStatusFnMock).toHaveBeenCalledWith({
      data: { id: 'u-1', status: 'disabled' },
    })

    await user.click(
      within(blockedDialog).getByRole('button', { name: '取消' }),
    )
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    const bobRow = within(screen.getByRole('table')).getAllByRole('row')[2]
    await user.click(within(bobRow).getByRole('button', { name: '启用' }))
    const enableDialog = await screen.findByRole('alertdialog')
    expect(within(enableDialog).getByText(/Bob Zhang/)).toBeInTheDocument()
    await user.click(
      within(enableDialog).getByRole('button', { name: '确认启用' }),
    )

    await waitFor(() => {
      expect(setUserStatusFnMock).toHaveBeenLastCalledWith({
        data: { id: 'u-2', status: 'active' },
      })
    })
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(
        within(
          within(screen.getByRole('table')).getAllByRole('row')[2],
        ).getByText('正常'),
      ).toBeInTheDocument()
    })
    expect(
      within(
        within(screen.getByRole('table')).getAllByRole('row')[2],
      ).getByRole('button', { name: '禁用' }),
    ).toBeInTheDocument()
  })

  it('requires AlertDialog confirmation before deleting a user, surfaces guardrail errors, and refreshes list', async () => {
    const user = userEvent.setup()

    listUsersFnMock
      .mockResolvedValueOnce(makeUsersResponse(sampleUsers))
      .mockResolvedValueOnce(makeUsersResponse([sampleUsers[0]]))
    deleteUserFnMock
      .mockRejectedValueOnce(new Error('不能删除当前登录的本人账号'))
      .mockResolvedValueOnce({ id: 'u-2', deleted: true })

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    const table = await screen.findByRole('table')
    const demoRow = within(table).getAllByRole('row')[1]
    await user.click(within(demoRow).getByRole('button', { name: '删除' }))

    const cancelAlertDialog = await screen.findByRole('alertdialog')
    expect(
      within(cancelAlertDialog).getByText(/Demo Admin/),
    ).toBeInTheDocument()
    await user.click(
      within(cancelAlertDialog).getByRole('button', { name: '取消' }),
    )
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(deleteUserFnMock).not.toHaveBeenCalled()

    await user.click(within(demoRow).getByRole('button', { name: '删除' }))
    const blockedDialog = await screen.findByRole('alertdialog')
    await user.click(
      within(blockedDialog).getByRole('button', { name: '确认删除' }),
    )

    expect(
      await within(blockedDialog).findByText('不能删除当前登录的本人账号'),
    ).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    await user.click(
      within(blockedDialog).getByRole('button', { name: '取消' }),
    )
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    const bobRow = within(screen.getByRole('table')).getAllByRole('row')[2]
    await user.click(within(bobRow).getByRole('button', { name: '删除' }))
    const deleteBobDialog = await screen.findByRole('alertdialog')
    await user.click(
      within(deleteBobDialog).getByRole('button', { name: '确认删除' }),
    )

    await waitFor(() => {
      expect(deleteUserFnMock).toHaveBeenLastCalledWith({
        data: { id: 'u-2' },
      })
    })
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(screen.queryByText('Bob Zhang')).not.toBeInTheDocument()
  })

  it('navigates back to the previous page when deleting the last item on page > 1', async () => {
    const user = userEvent.setup()

    listUsersFnMock
      .mockResolvedValueOnce(
        makeUsersResponse(sampleUsers, { total: 11, page: 1, totalPages: 2 }),
      )
      .mockResolvedValueOnce(
        makeUsersResponse([sampleUsers[1]], {
          total: 11,
          page: 2,
          totalPages: 2,
        }),
      )
      .mockResolvedValueOnce(
        makeUsersResponse(sampleUsers, { total: 10, page: 1, totalPages: 1 }),
      )
    deleteUserFnMock.mockResolvedValueOnce({ id: 'u-2', deleted: true })

    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: '下一页' }))
    await waitFor(() => {
      expect(screen.getByText('第 2 / 2 页，共 11 条')).toBeInTheDocument()
    })

    const bobRow = within(screen.getByRole('table')).getAllByRole('row')[1]
    await user.click(within(bobRow).getByRole('button', { name: '删除' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: '确认删除' }))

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
  })

  it('toggles column visibility from the view options menu', async () => {
    const user = userEvent.setup()
    const router = createUsersTestRouter('/users')
    render(<RouterProvider router={router} />)

    await screen.findByRole('table')
    expect(
      screen.getByRole('columnheader', { name: '手机' }),
    ).toBeInTheDocument()
    expect(screen.getByText('13800138000')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '列设置' }))
    const phoneMenuItem = await screen.findByRole('menuitemcheckbox', {
      name: '手机',
    })
    await user.click(phoneMenuItem)

    await waitFor(() => {
      expect(
        screen.queryByRole('columnheader', { name: '手机' }),
      ).not.toBeInTheDocument()
    })
    expect(screen.queryByText('13800138000')).not.toBeInTheDocument()

    await user.click(
      await screen.findByRole('menuitemcheckbox', { name: '手机' }),
    )
    await waitFor(() => {
      expect(
        screen.getByRole('columnheader', { name: '手机' }),
      ).toBeInTheDocument()
    })
    expect(screen.getByText('13800138000')).toBeInTheDocument()
  })

  it('exports all matching users with active filters and exports selected user IDs via /api/users/export', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn(
      async () =>
        new Response('\uFEFF账号,姓名\r\nalice,Alice Admin\r\n', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition':
              'attachment; filename="users-20260304-050607.csv"',
          },
        }),
    )
    globalThis.fetch = fetchMock

    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost/users-export')
    const revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    try {
      const router = createUsersTestRouter(
        '/users?search=alice&roleId=role_admin',
      )
      render(<RouterProvider router={router} />)

      await screen.findByRole('table')

      await user.click(screen.getByRole('button', { name: '导出' }))

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith('/api/users/export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            search: 'alice',
            roleId: 'role_admin',
          }),
        })
      })

      await user.click(screen.getByRole('checkbox', { name: '选择第 1 行' }))
      await user.click(screen.getByRole('button', { name: '导出' }))
      await user.click(
        await screen.findByRole('menuitem', { name: '导出已选 1 项' }),
      )

      await waitFor(() => {
        expect(fetchMock).toHaveBeenLastCalledWith('/api/users/export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            search: 'alice',
            roleId: 'role_admin',
            selectedIds: ['u-1'],
          }),
        })
      })
    } finally {
      createObjectURLSpy.mockRestore()
      revokeObjectURLSpy.mockRestore()
      anchorClickSpy.mockRestore()
    }
  })
})
