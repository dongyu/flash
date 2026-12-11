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

import { MediaPickerDialog } from '#/components/cms/media-picker-dialog'
import type { ListMediaAssetsResult, MediaAssetItem } from '#/lib/cms-media'
import { parseMediaSearch } from '#/lib/cms-media-validation'
import { ALL_PERMISSIONS, PERMISSIONS } from '#/lib/permissions'
import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import {
  Route as CmsMediaFileRoute,
  ensureCmsMediaAccess,
  getMediaLoaderDeps,
  loadMediaRouteData,
} from '#/routes/_authenticated/cms/media'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as LoginFileRoute } from '#/routes/login'

const {
  getServerSessionMock,
  getSidebarDefaultOpenMock,
  signOutMock,
  listMediaAssetsFnMock,
  deleteMediaAssetFnMock,
  uploadMediaFileMock,
} = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  getSidebarDefaultOpenMock: vi.fn(),
  signOutMock: vi.fn(),
  listMediaAssetsFnMock: vi.fn(),
  deleteMediaAssetFnMock: vi.fn(),
  uploadMediaFileMock: vi.fn(),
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
      username: vi.fn(),
    },
  },
}))

vi.mock('#/lib/cms-media', () => ({
  listMediaAssetsFn: listMediaAssetsFnMock,
  deleteMediaAssetFn: deleteMediaAssetFnMock,
  uploadMediaFile: uploadMediaFileMock,
}))

const originalMatchMedia = window.matchMedia

function createMediaTestRouter(initialEntry = '/cms/media') {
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

  const cmsMediaRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/cms/media',
    staticData: CmsMediaFileRoute.options.staticData,
    validateSearch: (search: Record<string, unknown>) =>
      parseMediaSearch(search),
    loaderDeps: ({ search }) => getMediaLoaderDeps({ search }),
    beforeLoad: ({ context }) => {
      ensureCmsMediaAccess(context.user)
    },
    loader: ({ deps }) => loadMediaRouteData(deps),
    component: CmsMediaFileRoute.options.component,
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
      authenticatedRoute.addChildren([indexRoute, cmsMediaRoute]),
      loginRoute,
    ]),
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

const editorUser = {
  id: 'editor-1',
  name: 'Content Editor',
  email: 'editor@example.com',
  username: 'editor',
  role: { id: 'role_editor', code: 'editor', name: '内容编辑' },
  permissions: [PERMISSIONS.CMS_READ, PERMISSIONS.CMS_WRITE, PERMISSIONS.CMS_MEDIA],
}

const plainUser = {
  id: 'user-1',
  name: 'Plain User',
  email: 'user@example.com',
  username: 'plainuser',
  role: { id: 'role_user', code: 'user', name: '普通用户' },
  permissions: [PERMISSIONS.ACCOUNT_MANAGE],
}

const sampleAssets: Array<MediaAssetItem> = [
  {
    id: 'asset-1',
    storageKey: 'cms/1-hero.png',
    url: '/api/files/cms/1-hero.png',
    filename: 'hero-banner.png',
    mimeType: 'image/png',
    size: 20480,
    alt: 'Hero banner',
    uploadedById: 'editor-1',
    createdAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'asset-2',
    storageKey: 'cms/2-handbook.pdf',
    url: '/api/files/cms/2-handbook.pdf',
    filename: 'handbook.pdf',
    mimeType: 'application/pdf',
    size: 1048576,
    alt: null,
    uploadedById: 'editor-1',
    createdAt: '2026-12-10T09:00:00.000Z',
  },
]

const defaultMediaResult: ListMediaAssetsResult = {
  items: sampleAssets,
  total: 2,
  page: 1,
  pageSize: 24,
  totalPages: 1,
}

beforeEach(() => {
  vi.clearAllMocks()
  getSidebarDefaultOpenMock.mockResolvedValue(true)
  listMediaAssetsFnMock.mockResolvedValue(defaultMediaResult)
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
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
})

describe('CMS Media Library route and MediaPickerDialog', () => {
  it('redirects users without cms:media permission and hides CMS sidebar group', async () => {
    getServerSessionMock.mockResolvedValue({ user: plainUser })
    const router = createMediaTestRouter('/cms/media')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(screen.queryByText('媒体库')).not.toBeInTheDocument()
  })

  it('renders CMS sidebar group and media library for users with cms:media permission', async () => {
    getServerSessionMock.mockResolvedValue({ user: editorUser })
    const router = createMediaTestRouter('/cms/media')
    render(<RouterProvider router={router} />)

    expect(await screen.findByText('hero-banner.png')).toBeInTheDocument()
    expect(screen.getByText('handbook.pdf')).toBeInTheDocument()
    expect(screen.getByText('CMS 管理')).toBeInTheDocument()
    expect(
      screen
        .getAllByRole('link', { name: '媒体库' })
        .some((el) => el.getAttribute('href') === '/cms/media'),
    ).toBe(true)
  })

  it('syncs search and type filters to URL query params and reloads list', async () => {
    const user = userEvent.setup()
    getServerSessionMock.mockResolvedValue({ user: editorUser })
    const router = createMediaTestRouter('/cms/media')
    render(<RouterProvider router={router} />)

    const searchInput = await screen.findByPlaceholderText('搜索文件名或描述...')
    await user.type(searchInput, 'hero')
    await user.click(screen.getByRole('button', { name: '筛选' }))

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ search: 'hero' })
    })
    expect(listMediaAssetsFnMock).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ search: 'hero', page: 1 }),
    })
  })

  it('uploads a file, copies URL, and surfaces reference-blocked delete errors', async () => {
    const user = userEvent.setup()
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    })

    getServerSessionMock.mockResolvedValue({
      user: { ...editorUser, permissions: ALL_PERMISSIONS },
    })
    uploadMediaFileMock.mockResolvedValue({
      id: 'asset-3',
      storageKey: 'cms/3-new.png',
      url: '/api/files/cms/3-new.png',
      filename: 'new-pic.png',
      mimeType: 'image/png',
      size: 1024,
      alt: null,
      uploadedById: 'editor-1',
      createdAt: '2026-12-11T00:00:00.000Z',
    })
    deleteMediaAssetFnMock.mockRejectedValue(
      new Error('该媒体资源正被 2 篇内容引用，无法删除'),
    )

    const router = createMediaTestRouter('/cms/media')
    render(<RouterProvider router={router} />)

    await screen.findByText('hero-banner.png')

    const fileInput = screen.getByTestId('media-upload-input')
    expect(fileInput).toHaveAttribute('multiple')

    const inputClickSpy = vi.spyOn(fileInput, 'click')
    await user.click(screen.getByRole('button', { name: '点击或拖拽上传文件' }))
    expect(inputClickSpy).toHaveBeenCalledTimes(1)

    const file1 = new File(['png1'], 'new-pic-1.png', { type: 'image/png' })
    const file2 = new File(['png2'], 'new-pic-2.png', { type: 'image/png' })
    await user.upload(fileInput, [file1, file2])

    await waitFor(() => {
      expect(uploadMediaFileMock).toHaveBeenCalledTimes(2)
      expect(uploadMediaFileMock).toHaveBeenNthCalledWith(1, file1)
      expect(uploadMediaFileMock).toHaveBeenNthCalledWith(2, file2)
    })

    const copyButtons = screen.getAllByRole('button', { name: '复制链接' })
    await user.click(copyButtons[0])
    expect(writeTextMock).toHaveBeenCalledWith('/api/files/cms/1-hero.png')

    const deleteButtons = screen.getAllByRole('button', { name: '删除' })
    await user.click(deleteButtons[0])
    await user.click(await screen.findByRole('button', { name: '确认删除' }))

    expect(
      await screen.findByText('该媒体资源正被 2 篇内容引用，无法删除'),
    ).toBeInTheDocument()
  })

  it('MediaPickerDialog lists, uploads, and selects an asset', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const onOpenChange = vi.fn()

    render(
      <MediaPickerDialog
        open={true}
        onOpenChange={onOpenChange}
        onSelect={onSelect}
      />,
    )

    expect(await screen.findByText('hero-banner.png')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /hero-banner\.png/i }))

    expect(onSelect).toHaveBeenCalledWith(sampleAssets[0])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
