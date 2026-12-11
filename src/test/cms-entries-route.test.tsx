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

import type { CmsEntryRecord, ListCmsEntriesResult } from '#/lib/cms-entry'
import type { ListMediaAssetsResult, MediaAssetItem } from '#/lib/cms-media'
import type { CmsCategoryRecord, CmsTagRecord } from '#/lib/cms-taxonomy'
import { parseCmsEntriesSearch } from '#/lib/cms-entry-validation'
import { PERMISSIONS } from '#/lib/permissions'
import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import {
  Route as CmsEntryEditFileRoute,
  loadEditCmsEntryData,
} from '#/routes/_authenticated/cms/entries/$entryId'
import {
  Route as CmsEntriesIndexFileRoute,
  ensureCmsReadAccess,
  getEntriesLoaderDeps,
  loadCmsEntriesData,
} from '#/routes/_authenticated/cms/entries/index'
import {
  Route as CmsEntryNewFileRoute,
  ensureCmsWriteAccess,
  loadNewCmsEntryData,
} from '#/routes/_authenticated/cms/entries/new'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as LoginFileRoute } from '#/routes/login'

const {
  getServerSessionMock,
  getSidebarDefaultOpenMock,
  signOutMock,
  signInUsernameMock,
  listCmsEntriesFnMock,
  getCmsEntryFnMock,
  createCmsEntryFnMock,
  updateCmsEntryFnMock,
  deleteCmsEntryFnMock,
  listCategoriesFnMock,
  listTagsFnMock,
  listMediaAssetsFnMock,
} = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  getSidebarDefaultOpenMock: vi.fn(),
  signOutMock: vi.fn(),
  signInUsernameMock: vi.fn(),
  listCmsEntriesFnMock: vi.fn(),
  getCmsEntryFnMock: vi.fn(),
  createCmsEntryFnMock: vi.fn(),
  updateCmsEntryFnMock: vi.fn(),
  deleteCmsEntryFnMock: vi.fn(),
  listCategoriesFnMock: vi.fn(),
  listTagsFnMock: vi.fn(),
  listMediaAssetsFnMock: vi.fn(),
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

vi.mock('#/lib/cms-entry', () => ({
  listCmsEntriesFn: listCmsEntriesFnMock,
  getCmsEntryFn: getCmsEntryFnMock,
  createCmsEntryFn: createCmsEntryFnMock,
  updateCmsEntryFn: updateCmsEntryFnMock,
  deleteCmsEntryFn: deleteCmsEntryFnMock,
}))

vi.mock('#/lib/cms-taxonomy', () => ({
  listCategoriesFn: listCategoriesFnMock,
  listTagsFn: listTagsFnMock,
}))

vi.mock('#/lib/cms-media', () => ({
  listMediaAssetsFn: listMediaAssetsFnMock,
  uploadMediaFile: vi.fn(),
}))

const originalMatchMedia = window.matchMedia

function createEntriesTestRouter(initialEntry = '/cms/entries') {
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

  const entriesIndexRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/cms/entries',
    staticData: CmsEntriesIndexFileRoute.options.staticData,
    validateSearch: (raw) => parseCmsEntriesSearch(raw),
    loaderDeps: ({ search }) => getEntriesLoaderDeps({ search }),
    beforeLoad: ({ context }) => {
      ensureCmsReadAccess(context.user)
    },
    loader: ({ deps }) => loadCmsEntriesData(deps),
    component: CmsEntriesIndexFileRoute.options.component,
  })

  const entriesNewRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/cms/entries/new',
    staticData: CmsEntryNewFileRoute.options.staticData,
    beforeLoad: ({ context }) => {
      ensureCmsWriteAccess(context.user)
    },
    loader: () => loadNewCmsEntryData(),
    component: CmsEntryNewFileRoute.options.component,
  })

  const entriesEditRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/cms/entries/$entryId',
    staticData: CmsEntryEditFileRoute.options.staticData,
    beforeLoad: ({ context }) => {
      ensureCmsReadAccess(context.user)
    },
    loader: ({ params }) => loadEditCmsEntryData(params.entryId),
    component: CmsEntryEditFileRoute.options.component,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    beforeLoad: LoginFileRoute.options.beforeLoad,
    component: LoginFileRoute.options.component,
  })

  const routeTree = rootRoute.addChildren([
    loginRoute,
    authenticatedRoute.addChildren([
      indexRoute,
      entriesIndexRoute,
      entriesNewRoute,
      entriesEditRoute,
    ]),
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

const sampleCategories: Array<CmsCategoryRecord> = [
  {
    id: 'cat-1',
    name: '工程实践',
    slug: 'engineering',
    description: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
]

const sampleTags: Array<CmsTagRecord> = [
  {
    id: 'tag-1',
    name: 'TypeScript',
    slug: 'typescript',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
]

const sampleEntry: CmsEntryRecord = {
  id: 'entry-1',
  type: 'post',
  title: 'First Post',
  slug: 'first-post',
  excerpt: 'Summary',
  content: '# Hello World',
  status: 'draft',
  publishedAt: null,
  categoryId: 'cat-1',
  category: { id: 'cat-1', name: '工程实践', slug: 'engineering' },
  tags: [{ id: 'tag-1', name: 'TypeScript', slug: 'typescript' }],
  coverAssetId: null,
  coverAsset: null,
  authorId: 'user-1',
  author: { id: 'user-1', name: 'Editor' },
  metaTitle: 'Meta Title',
  metaDescription: 'Meta Desc',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

const samplePageEntry: CmsEntryRecord = {
  ...sampleEntry,
  id: 'entry-2',
  type: 'page',
  title: 'About Page',
  slug: 'about',
  status: 'published',
  publishedAt: '2026-12-02T00:00:00.000Z',
  categoryId: null,
  category: null,
  tags: [],
}

const sampleAsset: MediaAssetItem = {
  id: 'asset-1',
  storageKey: 'cms/hero.png',
  url: '/api/files/cms/hero.png',
  filename: 'hero.png',
  mimeType: 'image/png',
  size: 2048,
  alt: 'Hero Image',
  uploadedById: 'user-1',
  createdAt: '2026-12-01T00:00:00.000Z',
}

function makeListResult(
  items: Array<CmsEntryRecord> = [sampleEntry, samplePageEntry],
): ListCmsEntriesResult {
  return {
    items,
    total: items.length,
    page: 1,
    pageSize: 20,
    totalPages: items.length > 0 ? 1 : 0,
  }
}

describe('cms entries routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getSidebarDefaultOpenMock.mockResolvedValue(true)
    listCategoriesFnMock.mockResolvedValue(sampleCategories)
    listTagsFnMock.mockResolvedValue(sampleTags)
    listCmsEntriesFnMock.mockResolvedValue(makeListResult())
    getCmsEntryFnMock.mockResolvedValue(sampleEntry)
    createCmsEntryFnMock.mockResolvedValue(sampleEntry)
    updateCmsEntryFnMock.mockResolvedValue(sampleEntry)
    deleteCmsEntryFnMock.mockResolvedValue({ deleted: true, id: 'entry-1' })
    listMediaAssetsFnMock.mockResolvedValue({
      items: [sampleAsset],
      total: 1,
      page: 1,
      pageSize: 12,
      totalPages: 1,
    } satisfies ListMediaAssetsResult)

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  })

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: originalMatchMedia,
    })
  })

  it('redirects when user lacks cms:read or cms:write', () => {
    expect(() =>
      ensureCmsReadAccess({ permissions: [PERMISSIONS.ACCOUNT_MANAGE] }),
    ).toThrow()
    expect(() =>
      ensureCmsWriteAccess({ permissions: [PERMISSIONS.CMS_READ] }),
    ).toThrow()
  })

  it('renders /cms/entries list, sidebar item, preview links, URL filter sync, and delete confirmation', async () => {
    getServerSessionMock.mockResolvedValue({
      user: {
        id: 'user-1',
        name: 'Admin',
        email: 'admin@example.com',
        username: 'admin',
        role: { id: 'role_admin', code: 'admin', name: '管理员' },
        permissions: [
          PERMISSIONS.CMS_READ,
          PERMISSIONS.CMS_WRITE,
          PERMISSIONS.CMS_PUBLISH,
          PERMISSIONS.CMS_MEDIA,
        ],
      },
    })

    const user = userEvent.setup()
    const router = createEntriesTestRouter('/cms/entries')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(screen.getByText('First Post')).toBeInTheDocument()
    })

    const entryNavLinks = screen.getAllByRole('link', { name: /内容管理/ })
    expect(entryNavLinks[0]).toHaveAttribute('href', '/cms/entries')

    const previewLinks = screen.getAllByRole('link', { name: '预览' })
    expect(previewLinks[0]).toHaveAttribute(
      'href',
      '/posts/first-post?preview=true',
    )
    expect(previewLinks[1]).toHaveAttribute('href', '/p/about?preview=true')

    const searchInput = screen.getByPlaceholderText('搜索标题或 Slug...')
    await user.type(searchInput, 'First')
    await user.click(screen.getByRole('button', { name: '筛选' }))

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ search: 'First' })
    })

    const deleteButtons = screen.getAllByRole('button', { name: /删除/ })
    await user.click(deleteButtons[0])

    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: '确认删除' }))

    await waitFor(() => {
      expect(deleteCmsEntryFnMock).toHaveBeenCalledWith({
        data: { id: 'entry-1' },
      })
    })
  })

  it('renders /cms/entries/new WYSIWYG editor, enforces cms:publish in UI, inserts media, and creates draft', async () => {
    getServerSessionMock.mockResolvedValue({
      user: {
        id: 'user-2',
        name: 'Editor',
        email: 'editor@example.com',
        username: 'editor',
        role: { id: 'role_editor', code: 'editor', name: '内容编辑' },
        permissions: [
          PERMISSIONS.CMS_READ,
          PERMISSIONS.CMS_WRITE,
          PERMISSIONS.CMS_MEDIA,
        ],
      },
    })

    const user = userEvent.setup()
    const router = createEntriesTestRouter('/cms/entries/new')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(screen.getByLabelText('标题')).toBeInTheDocument()
    })

    await user.type(screen.getByLabelText('标题'), 'New Editor Post')

    const editorTextbox = await screen.findByRole('textbox', {
      name: '正文内容',
    })
    expect(editorTextbox).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '加粗' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '二级标题' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '插入表格' })).toBeInTheDocument()

    expect(
      screen.getByText(/当前角色无发布权限/),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '插入图片' }))
    await waitFor(() => {
      expect(screen.getByText('hero.png')).toBeInTheDocument()
    })
    await user.click(screen.getByText('hero.png'))

    await waitFor(() => {
      expect(
        editorTextbox.querySelector('img[src="/api/files/cms/hero.png"]'),
      ).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: '保存内容' }))

    await waitFor(() => {
      expect(createCmsEntryFnMock).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: 'post',
          title: 'New Editor Post',
          status: 'draft',
          content: expect.stringContaining('/api/files/cms/hero.png'),
        }),
      })
    })
  })

  it('hides delete action on /cms/entries for editor without cms:publish', async () => {
    getServerSessionMock.mockResolvedValue({
      user: {
        id: 'user-2',
        name: 'Editor',
        email: 'editor@example.com',
        username: 'editor',
        role: { id: 'role_editor', code: 'editor', name: '内容编辑' },
        permissions: [
          PERMISSIONS.CMS_READ,
          PERMISSIONS.CMS_WRITE,
          PERMISSIONS.CMS_MEDIA,
        ],
      },
    })

    const router = createEntriesTestRouter('/cms/entries')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(screen.getByText('First Post')).toBeInTheDocument()
    })

    expect(screen.queryByRole('button', { name: /删除/ })).not.toBeInTheDocument()
  })
})
