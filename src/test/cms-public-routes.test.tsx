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

import type { CmsEntryRecord } from '#/lib/cms-entry-service'
import { Route as PublicPageFileRoute } from '#/routes/p/$slug'
import { Route as PublicPostDetailFileRoute } from '#/routes/posts/$slug'
import { Route as PublicPostsIndexFileRoute } from '#/routes/posts/index'

const {
  listPublicPostsFnMock,
  listPublicCategoriesFnMock,
  listPublicTagsFnMock,
  getPublicEntryFnMock,
} = vi.hoisted(() => ({
  listPublicPostsFnMock: vi.fn(),
  listPublicCategoriesFnMock: vi.fn(),
  listPublicTagsFnMock: vi.fn(),
  getPublicEntryFnMock: vi.fn(),
}))

vi.mock('#/lib/cms-public', () => ({
  listPublicPostsFn: listPublicPostsFnMock,
  listPublicCategoriesFn: listPublicCategoriesFnMock,
  listPublicTagsFn: listPublicTagsFnMock,
  getPublicEntryFn: getPublicEntryFnMock,
}))

const samplePost: CmsEntryRecord = {
  id: 'post-1',
  type: 'post',
  title: 'TypeScript 实战指南',
  slug: 'typescript-guide',
  excerpt: '深入浅出 TypeScript 类型系统',
  content:
    '<h1>章节一</h1><p>这是<strong>加粗</strong>内容。</p><pre><code class="language-ts">const x: number = 42</code></pre>',
  status: 'published',
  publishedAt: '2026-05-10T08:00:00.000Z',
  categoryId: 'cat-1',
  category: { id: 'cat-1', name: '技术', slug: 'tech' },
  tags: [{ id: 'tag-1', name: 'TypeScript', slug: 'typescript' }],
  coverAssetId: 'asset-1',
  coverAsset: {
    id: 'asset-1',
    url: '/api/files/cover.png',
    filename: 'cover.png',
    alt: '封面图',
  },
  authorId: 'user-1',
  author: { id: 'user-1', name: 'Alice' },
  metaTitle: 'TS 实战 SEO 标题',
  metaDescription: 'TS 实战 SEO 描述',
  createdAt: '2026-05-01T08:00:00.000Z',
  updatedAt: '2026-05-10T08:00:00.000Z',
}

const samplePage: CmsEntryRecord = {
  id: 'page-1',
  type: 'page',
  title: '关于我们',
  slug: 'about',
  excerpt: '了解 Flash 团队',
  content: '<h2>我们的使命</h2><p>打造现代化的内容管理系统。</p>',
  status: 'published',
  publishedAt: '2026-05-01T08:00:00.000Z',
  categoryId: null,
  category: null,
  tags: [],
  coverAssetId: null,
  coverAsset: null,
  authorId: 'user-1',
  author: { id: 'user-1', name: 'Alice' },
  metaTitle: null,
  metaDescription: null,
  createdAt: '2026-05-01T08:00:00.000Z',
  updatedAt: '2026-05-01T08:00:00.000Z',
}

function createPublicTestRouter(initialEntry: string) {
  const rootRoute = createRootRoute({
    component: () => <Outlet />,
  })

  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <div>Admin Home</div>,
  })

  const postsIndexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/posts',
    validateSearch: PublicPostsIndexFileRoute.options.validateSearch,
    loaderDeps: PublicPostsIndexFileRoute.options.loaderDeps,
    loader: PublicPostsIndexFileRoute.options.loader,
    component: PublicPostsIndexFileRoute.options.component,
  })

  const postDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/posts/$slug',
    validateSearch: PublicPostDetailFileRoute.options.validateSearch,
    loaderDeps: PublicPostDetailFileRoute.options.loaderDeps,
    loader: PublicPostDetailFileRoute.options.loader,
    notFoundComponent: PublicPostDetailFileRoute.options.notFoundComponent,
    component: PublicPostDetailFileRoute.options.component,
  })

  const pageDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/p/$slug',
    validateSearch: PublicPageFileRoute.options.validateSearch,
    loaderDeps: PublicPageFileRoute.options.loaderDeps,
    loader: PublicPageFileRoute.options.loader,
    notFoundComponent: PublicPageFileRoute.options.notFoundComponent,
    component: PublicPageFileRoute.options.component,
  })

  const routeTree = rootRoute.addChildren([
    homeRoute,
    postsIndexRoute,
    postDetailRoute,
    pageDetailRoute,
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

describe('cms public routes integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listPublicCategoriesFnMock.mockResolvedValue([
      { id: 'cat-1', name: '技术', slug: 'tech', description: null, postCount: 1 },
    ])
    listPublicTagsFnMock.mockResolvedValue([
      { id: 'tag-1', name: 'TypeScript', slug: 'typescript', postCount: 1 },
    ])
    listPublicPostsFnMock.mockResolvedValue({
      items: [samplePost],
      total: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders /posts list and syncs filter search form with URL', async () => {
    const user = userEvent.setup()
    const router = createPublicTestRouter('/posts')

    render(<RouterProvider router={router} />)

    expect(await screen.findByText('TypeScript 实战指南')).toBeInTheDocument()
    expect(screen.getByText('深入浅出 TypeScript 类型系统')).toBeInTheDocument()
    expect(screen.getByText('技术')).toBeInTheDocument()
    expect(screen.getByText('#TypeScript')).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: /管理后台/ }).length,
    ).toBeGreaterThanOrEqual(1)

    const searchInput = screen.getByLabelText('搜索文章')
    await user.type(searchInput, 'TypeScript')
    await user.click(screen.getByRole('button', { name: '筛选' }))

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ search: 'TypeScript' })
    })
  })

  it('renders /posts/$slug with Markdown content and SEO head meta', async () => {
    getPublicEntryFnMock.mockResolvedValue({
      entry: samplePost,
      isPreview: false,
    })

    const router = createPublicTestRouter('/posts/typescript-guide')
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: 'TypeScript 实战指南' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '章节一' })).toBeInTheDocument()
    expect(screen.getByText('加粗')).toBeInTheDocument()
    expect(screen.queryByText('预览模式')).not.toBeInTheDocument()

    const headResult = await PublicPostDetailFileRoute.options.head?.({
      loaderData: { entry: samplePost, isPreview: false },
    } as never)
    expect(headResult?.meta).toEqual(
      expect.arrayContaining([
        { title: 'TS 实战 SEO 标题' },
        { name: 'description', content: 'TS 实战 SEO 描述' },
      ]),
    )
  })

  it('renders preview banner on /posts/$slug?preview=true when authorized, and 404 when unauthorized', async () => {
    getPublicEntryFnMock.mockResolvedValueOnce({
      entry: { ...samplePost, status: 'draft' },
      isPreview: true,
    })

    const previewRouter = createPublicTestRouter(
      '/posts/typescript-guide?preview=true',
    )
    render(<RouterProvider router={previewRouter} />)

    expect(await screen.findByText('预览模式')).toBeInTheDocument()
    expect(screen.getByText(/草稿/)).toBeInTheDocument()

    getPublicEntryFnMock.mockResolvedValueOnce(null)
    const deniedRouter = createPublicTestRouter(
      '/posts/secret-draft?preview=true',
    )
    render(<RouterProvider router={deniedRouter} />)

    expect(await screen.findByText('文章不存在')).toBeInTheDocument()
  })

  it('renders /p/$slug with fallback SEO meta and 404 when missing', async () => {
    getPublicEntryFnMock.mockResolvedValueOnce({
      entry: samplePage,
      isPreview: false,
    })

    const router = createPublicTestRouter('/p/about')
    render(<RouterProvider router={router} />)

    expect(
      await screen.findByRole('heading', { name: '关于我们' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '我们的使命' })).toBeInTheDocument()

    const headResult = await PublicPageFileRoute.options.head?.({
      loaderData: { entry: samplePage, isPreview: false },
    } as never)
    expect(headResult?.meta).toEqual(
      expect.arrayContaining([
        { title: '关于我们' },
        { name: 'description', content: '了解 Flash 团队' },
      ]),
    )

    getPublicEntryFnMock.mockResolvedValueOnce(null)
    const missingRouter = createPublicTestRouter('/p/missing-page')
    render(<RouterProvider router={missingRouter} />)

    expect(await screen.findByText('页面不存在')).toBeInTheDocument()
  })
})
