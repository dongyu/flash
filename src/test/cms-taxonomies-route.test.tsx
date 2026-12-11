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

import type {
  CmsCategoryRecord,
  CmsTagRecord,
} from '#/lib/cms-taxonomy'
import { PERMISSIONS } from '#/lib/permissions'
import { Route as AuthenticatedFileRoute } from '#/routes/_authenticated'
import {
  Route as CmsTaxonomiesFileRoute,
  ensureCmsReadAccess,
  loadCmsTaxonomiesData,
} from '#/routes/_authenticated/cms/taxonomies'
import { Route as HomeOverviewFileRoute } from '#/routes/_authenticated/index'
import { Route as LoginFileRoute } from '#/routes/login'

const {
  getServerSessionMock,
  getSidebarDefaultOpenMock,
  signOutMock,
  signInUsernameMock,
  listCategoriesFnMock,
  createCategoryFnMock,
  updateCategoryFnMock,
  deleteCategoryFnMock,
  listTagsFnMock,
  createTagFnMock,
  updateTagFnMock,
  deleteTagFnMock,
} = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  getSidebarDefaultOpenMock: vi.fn(),
  signOutMock: vi.fn(),
  signInUsernameMock: vi.fn(),
  listCategoriesFnMock: vi.fn(),
  createCategoryFnMock: vi.fn(),
  updateCategoryFnMock: vi.fn(),
  deleteCategoryFnMock: vi.fn(),
  listTagsFnMock: vi.fn(),
  createTagFnMock: vi.fn(),
  updateTagFnMock: vi.fn(),
  deleteTagFnMock: vi.fn(),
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

vi.mock('#/lib/cms-taxonomy', () => ({
  listCategoriesFn: listCategoriesFnMock,
  createCategoryFn: createCategoryFnMock,
  updateCategoryFn: updateCategoryFnMock,
  deleteCategoryFn: deleteCategoryFnMock,
  listTagsFn: listTagsFnMock,
  createTagFn: createTagFnMock,
  updateTagFn: updateTagFnMock,
  deleteTagFn: deleteTagFnMock,
}))

const originalMatchMedia = window.matchMedia

function createTaxonomiesTestRouter(initialEntry = '/cms/taxonomies') {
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

  const taxonomiesRoute = createRoute({
    getParentRoute: () => authenticatedRoute,
    path: '/cms/taxonomies',
    staticData: CmsTaxonomiesFileRoute.options.staticData,
    beforeLoad: ({ context }) => {
      ensureCmsReadAccess(context.user)
    },
    loader: () => loadCmsTaxonomiesData(),
    component: CmsTaxonomiesFileRoute.options.component,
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
      authenticatedRoute.addChildren([indexRoute, taxonomiesRoute]),
      loginRoute,
    ]),
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

const editorUser = {
  id: 'editor-1',
  name: 'CMS Editor',
  email: 'editor@flash.local',
  image: null,
  username: 'editor',
  phone: null,
  status: 'active' as const,
  role: { id: 'role_editor', code: 'editor', name: '内容编辑' },
  permissions: [PERMISSIONS.CMS_READ, PERMISSIONS.CMS_WRITE, PERMISSIONS.CMS_MEDIA],
}

const readOnlyCmsUser = {
  ...editorUser,
  id: 'reader-1',
  username: 'reader',
  permissions: [PERMISSIONS.CMS_READ],
}

const plainUser = {
  ...editorUser,
  id: 'member-1',
  username: 'member',
  role: { id: 'role_user', code: 'user', name: '普通用户' },
  permissions: [PERMISSIONS.ACCOUNT_MANAGE],
}

const sampleCategories: Array<CmsCategoryRecord> = [
  {
    id: 'cat-1',
    name: '技术专栏',
    slug: 'tech',
    description: '工程实践与架构分享',
    createdAt: '2026-01-05T08:30:00.000Z',
    updatedAt: '2026-01-05T08:30:00.000Z',
  },
]

const sampleTags: Array<CmsTagRecord> = [
  {
    id: 'tag-1',
    name: 'TypeScript',
    slug: 'typescript',
    createdAt: '2026-01-05T08:30:00.000Z',
    updatedAt: '2026-01-05T08:30:00.000Z',
  },
]

describe('/cms/taxonomies route and CMS sidebar group', () => {
  beforeEach(() => {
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

    getSidebarDefaultOpenMock.mockResolvedValue(true)
    listCategoriesFnMock.mockResolvedValue(sampleCategories)
    listTagsFnMock.mockResolvedValue(sampleTags)
    createCategoryFnMock.mockResolvedValue({
      id: 'cat-2',
      name: '产品动态',
      slug: 'product-updates',
      description: null,
      createdAt: '2026-01-06T08:30:00.000Z',
      updatedAt: '2026-01-06T08:30:00.000Z',
    })
    updateCategoryFnMock.mockResolvedValue({
      ...sampleCategories[0],
      name: '技术专栏 v2',
    })
    deleteCategoryFnMock.mockResolvedValue({ deleted: true, id: 'cat-1' })
    createTagFnMock.mockResolvedValue({
      id: 'tag-2',
      name: 'React',
      slug: 'react',
      createdAt: '2026-01-06T08:30:00.000Z',
      updatedAt: '2026-01-06T08:30:00.000Z',
    })
    updateTagFnMock.mockResolvedValue({
      ...sampleTags[0],
      name: 'TS',
      slug: 'ts',
    })
    deleteTagFnMock.mockResolvedValue({ deleted: true, id: 'tag-1' })
  })

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: originalMatchMedia,
    })
    vi.clearAllMocks()
  })

  it('redirects users without cms:read away from /cms/taxonomies and hides CMS sidebar group', async () => {
    getServerSessionMock.mockResolvedValue({ user: plainUser })
    const router = createTaxonomiesTestRouter('/cms/taxonomies')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(screen.queryByText('分类与标签')).not.toBeInTheDocument()
  })

  it('renders CMS sidebar item and allows creating, editing, and deleting categories and tags', async () => {
    const user = userEvent.setup()
    getServerSessionMock.mockResolvedValue({ user: editorUser })
    const router = createTaxonomiesTestRouter('/cms/taxonomies')
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { name: '分类与标签' })).toBeInTheDocument()
    expect(screen.getByText('CMS')).toBeInTheDocument()
    expect(screen.getByText('技术专栏')).toBeInTheDocument()

    // Create category with Zod validation check first
    await user.click(screen.getByRole('button', { name: /新建分类/ }))
    const createDialog = await screen.findByRole('dialog')
    await user.click(within(createDialog).getByRole('button', { name: '创建分类' }))
    expect(await within(createDialog).findByText('请输入名称')).toBeInTheDocument()

    await user.type(within(createDialog).getByLabelText('名称'), '产品动态')
    await user.type(within(createDialog).getByLabelText('Slug'), 'product-updates')
    await user.click(within(createDialog).getByRole('button', { name: '创建分类' }))

    await waitFor(() => {
      expect(createCategoryFnMock).toHaveBeenCalledWith({
        data: {
          name: '产品动态',
          slug: 'product-updates',
          description: null,
        },
      })
    })

    // Switch to Tags tab and create a tag
    await user.click(screen.getByRole('tab', { name: /标签/ }))
    expect(await screen.findByText('TypeScript')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /新建标签/ }))
    const tagDialog = await screen.findByRole('dialog')
    await user.type(within(tagDialog).getByLabelText('名称'), 'React')
    await user.click(within(tagDialog).getByRole('button', { name: '创建标签' }))

    await waitFor(() => {
      expect(createTagFnMock).toHaveBeenCalledWith({
        data: {
          name: 'React',
          slug: null,
        },
      })
    })

    // Edit tag
    await user.click(screen.getByRole('button', { name: '编辑标签 TypeScript' }))
    const editTagDialog = await screen.findByRole('dialog')
    const tagNameInput = within(editTagDialog).getByLabelText('名称')
    await user.clear(tagNameInput)
    await user.type(tagNameInput, 'TS')
    await user.click(within(editTagDialog).getByRole('button', { name: '保存修改' }))

    await waitFor(() => {
      expect(updateTagFnMock).toHaveBeenCalledWith({
        data: {
          id: 'tag-1',
          name: 'TS',
          slug: 'typescript',
        },
      })
    })

    // Delete tag
    await user.click(screen.getByRole('button', { name: '删除标签 TypeScript' }))
    const deleteDialog = await screen.findByRole('alertdialog')
    await user.click(within(deleteDialog).getByRole('button', { name: '确认删除' }))

    await waitFor(() => {
      expect(deleteTagFnMock).toHaveBeenCalledWith({
        data: { id: 'tag-1' },
      })
    })

    // Switch back to Categories tab and edit/delete category
    await user.click(screen.getByRole('tab', { name: /分类/ }))
    await user.click(screen.getByRole('button', { name: '编辑分类 技术专栏' }))
    const editCatDialog = await screen.findByRole('dialog')
    const catNameInput = within(editCatDialog).getByLabelText('名称')
    await user.clear(catNameInput)
    await user.type(catNameInput, '技术专栏 v2')
    await user.click(within(editCatDialog).getByRole('button', { name: '保存修改' }))

    await waitFor(() => {
      expect(updateCategoryFnMock).toHaveBeenCalledWith({
        data: {
          id: 'cat-1',
          name: '技术专栏 v2',
          slug: 'tech',
          description: '工程实践与架构分享',
        },
      })
    })

    await user.click(screen.getByRole('button', { name: '删除分类 技术专栏' }))
    const deleteCatDialog = await screen.findByRole('alertdialog')
    await user.click(within(deleteCatDialog).getByRole('button', { name: '确认删除' }))

    await waitFor(() => {
      expect(deleteCategoryFnMock).toHaveBeenCalledWith({
        data: { id: 'cat-1' },
      })
    })
  })

  it('hides write actions when user only has cms:read', async () => {
    getServerSessionMock.mockResolvedValue({ user: readOnlyCmsUser })
    const router = createTaxonomiesTestRouter('/cms/taxonomies')
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { name: '分类与标签' })).toBeInTheDocument()
    expect(screen.getByText('技术专栏')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /新建分类/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /编辑/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /删除/ })).not.toBeInTheDocument()
  })
})
