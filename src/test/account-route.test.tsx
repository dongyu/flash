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

import { PERMISSIONS } from '#/lib/permissions'
import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as AccountSettingsFileRoute } from '#/routes/_authenticated/settings/account'
import { Route as LoginFileRoute } from '#/routes/login'

const {
  getServerSessionMock,
  getSidebarDefaultOpenMock,
  signOutMock,
  signInUsernameMock,
  updateMyProfileFnMock,
  changeMyPasswordFnMock,
} = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  getSidebarDefaultOpenMock: vi.fn(),
  signOutMock: vi.fn(),
  signInUsernameMock: vi.fn(),
  updateMyProfileFnMock: vi.fn(),
  changeMyPasswordFnMock: vi.fn(),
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

vi.mock('#/lib/account-settings', () => ({
  updateMyProfileFn: updateMyProfileFnMock,
  changeMyPasswordFn: changeMyPasswordFnMock,
}))

const originalMatchMedia = window.matchMedia
const originalImage = window.Image
const originalFetch = globalThis.fetch

function createAccountTestRouter(initialEntry = '/settings/account') {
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

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: LoginFileRoute.options.validateSearch,
    beforeLoad: LoginFileRoute.options.beforeLoad,
    component: LoginFileRoute.options.component,
  })

  return createRouter({
    routeTree: rootRoute.addChildren([
      authenticatedRoute.addChildren([indexRoute, accountRoute]),
      loginRoute,
    ]),
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

const baseSessionUser = {
  id: 'user-1',
  name: 'Alice Chen',
  email: 'alice@flash.local',
  image: '/api/files/avatars/alice-old.png' as string | null,
  username: 'alice',
  phone: '13800138000' as string | null,
  status: 'active' as const,
  role: { id: 'role_user', code: 'user', name: '普通用户' },
  permissions: [PERMISSIONS.ACCOUNT_MANAGE],
}

beforeEach(() => {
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

  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: 1024,
  })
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
  signOutMock.mockReset()
  signInUsernameMock.mockReset()
  updateMyProfileFnMock.mockReset()
  changeMyPasswordFnMock.mockReset()

  getServerSessionMock.mockResolvedValue({ user: baseSessionUser })
  getSidebarDefaultOpenMock.mockResolvedValue(true)
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
  window.Image = originalImage
  globalThis.fetch = originalFetch
})

describe('/settings/account route', () => {
  it('displays read-only username and role badge without allowing edits to username or role', async () => {
    const router = createAccountTestRouter('/settings/account')
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: '账户设置' }),
    ).toBeInTheDocument()

    const usernameInput = screen.getByLabelText('账号')
    expect(usernameInput).toHaveValue('alice')
    expect(usernameInput).toBeDisabled()
    expect(usernameInput).toHaveAttribute('readonly')

    expect(screen.getByText('普通用户')).toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: '角色' }),
    ).not.toBeInTheDocument()
  })

  it('validates profile fields, uploads avatar, saves changes, and refreshes NavUser via router.invalidate', async () => {
    const user = userEvent.setup()
    let currentUser = { ...baseSessionUser }
    getServerSessionMock.mockImplementation(async () => ({ user: currentUser }))

    globalThis.fetch = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          key: 'avatars/alice-new.webp',
          url: '/api/files/avatars/alice-new.webp',
          visibility: 'public',
        },
        { status: 201 },
      ),
    )

    updateMyProfileFnMock.mockImplementation(async ({ data }) => {
      currentUser = {
        ...currentUser,
        name: data.name,
        phone: data.phone ?? null,
        image: data.image ?? null,
      }
      return currentUser
    })

    const router = createAccountTestRouter('/settings/account')
    const { container } = render(<RouterProvider router={router} />)

    const nameInput = await screen.findByLabelText('昵称')
    const phoneInput = screen.getByLabelText('手机号')
    expect(nameInput).toHaveValue('Alice Chen')
    expect(phoneInput).toHaveValue('13800138000')

    await user.clear(nameInput)
    await user.clear(phoneInput)
    await user.type(phoneInput, '12345')
    await user.click(screen.getByRole('button', { name: '保存资料' }))

    expect(await screen.findByText('请输入昵称')).toBeInTheDocument()
    expect(screen.getByText('请输入有效的中国大陆手机号')).toBeInTheDocument()
    expect(updateMyProfileFnMock).not.toHaveBeenCalled()

    await user.type(nameInput, 'Alice Wang')
    await user.clear(phoneInput)
    await user.type(phoneInput, '13900139000')

    const file = new File(['webp-bytes'], 'avatar.webp', { type: 'image/webp' })
    await user.upload(screen.getByLabelText('选择头像文件'), file)
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Alice Wang' })).toHaveAttribute(
        'src',
        '/api/files/avatars/alice-new.webp',
      )
    })

    await user.click(screen.getByRole('button', { name: '保存资料' }))

    await waitFor(() => {
      expect(updateMyProfileFnMock).toHaveBeenCalledWith({
        data: {
          name: 'Alice Wang',
          phone: '13900139000',
          image: '/api/files/avatars/alice-new.webp',
        },
      })
    })

    expect(await screen.findByRole('status')).toHaveTextContent(
      '个人资料已更新',
    )

    const footer = container.querySelector(
      '[data-slot="sidebar-footer"]',
    ) as HTMLElement
    await waitFor(() => {
      expect(within(footer).getByText('Alice Wang')).toBeInTheDocument()
      expect(
        within(footer).getByRole('img', { name: 'Alice Wang' }),
      ).toHaveAttribute('src', '/api/files/avatars/alice-new.webp')
    })

    await user.clear(phoneInput)
    await user.click(screen.getByRole('button', { name: '清除头像' }))
    await user.click(screen.getByRole('button', { name: '保存资料' }))

    await waitFor(() => {
      expect(updateMyProfileFnMock).toHaveBeenLastCalledWith({
        data: {
          name: 'Alice Wang',
          phone: null,
          image: null,
        },
      })
    })

    await waitFor(() => {
      expect(within(footer).queryByRole('img')).not.toBeInTheDocument()
      expect(within(footer).getByText('A')).toBeInTheDocument()
    })
  })

  it('surfaces server error when profile update fails', async () => {
    const user = userEvent.setup()
    updateMyProfileFnMock.mockRejectedValue(
      new Error('该手机号已被其他用户使用'),
    )

    const router = createAccountTestRouter('/settings/account')
    render(<RouterProvider router={router} />)

    const phoneInput = await screen.findByLabelText('手机号')
    await user.clear(phoneInput)
    await user.type(phoneInput, '13911112222')
    await user.click(screen.getByRole('button', { name: '保存资料' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '该手机号已被其他用户使用',
    )
  })

  it('validates password form, surfaces wrong currentPassword error, and resets on success', async () => {
    const user = userEvent.setup()
    changeMyPasswordFnMock
      .mockRejectedValueOnce(new Error('原密码错误'))
      .mockResolvedValueOnce({ status: true })

    const router = createAccountTestRouter('/settings/account')
    render(<RouterProvider router={router} />)

    const currentPasswordInput = await screen.findByLabelText('原密码')
    const newPasswordInput = screen.getByLabelText('新密码')
    const confirmPasswordInput = screen.getByLabelText('确认新密码')

    await user.click(screen.getByRole('button', { name: '修改密码' }))
    expect(await screen.findByText('请输入原密码')).toBeInTheDocument()
    expect(screen.getByText('请输入密码')).toBeInTheDocument()
    expect(screen.getByText('请再次输入新密码')).toBeInTheDocument()
    expect(changeMyPasswordFnMock).not.toHaveBeenCalled()

    await user.type(currentPasswordInput, 'WrongPass123!')
    await user.type(newPasswordInput, 'short')
    await user.type(confirmPasswordInput, 'mismatch')
    await user.click(screen.getByRole('button', { name: '修改密码' }))

    expect(
      await screen.findByText('密码长度至少为 8 个字符'),
    ).toBeInTheDocument()
    expect(screen.getByText('两次输入的新密码不一致')).toBeInTheDocument()
    expect(changeMyPasswordFnMock).not.toHaveBeenCalled()

    const toggleButton = screen.getByRole('button', { name: '显示原密码' })
    expect(currentPasswordInput).toHaveAttribute('type', 'password')
    await user.click(toggleButton)
    expect(currentPasswordInput).toHaveAttribute('type', 'text')

    await user.clear(newPasswordInput)
    await user.clear(confirmPasswordInput)
    await user.type(newPasswordInput, 'NewPassword123!')
    await user.type(confirmPasswordInput, 'NewPassword123!')
    await user.click(screen.getByRole('button', { name: '修改密码' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('原密码错误')

    await user.clear(currentPasswordInput)
    await user.type(currentPasswordInput, 'OldPassword123!')
    await user.click(screen.getByRole('button', { name: '修改密码' }))

    await waitFor(() => {
      expect(changeMyPasswordFnMock).toHaveBeenLastCalledWith({
        data: {
          currentPassword: 'OldPassword123!',
          newPassword: 'NewPassword123!',
          confirmPassword: 'NewPassword123!',
        },
      })
    })

    expect(await screen.findByRole('status')).toHaveTextContent('密码已修改')
    expect(currentPasswordInput).toHaveValue('')
    expect(newPasswordInput).toHaveValue('')
    expect(confirmPasswordInput).toHaveValue('')
  })
})
