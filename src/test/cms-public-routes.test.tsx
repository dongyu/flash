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

import type { CmsEntryRecord } from '#/lib/cms-entry'
import { Route as PublicPostsIndexFileRoute } from '#/routes/posts/index'
import {
  Route as PublicPostDetailFileRoute,
  loadPublicEntryDetail,
} from '#/routes/posts/$id'
import { parsePublicPostsSearch } from '#/lib/cms-public-validation'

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
  title: 'TypeScript 实战',
  content:
    '<h1>章节一</h1><p>这是<strong>加粗</strong>内容。</p><pre><code class="language-ts">const x: number = 42</code></pre>',
  status: 'published',
  categoryId: 'cat-1',
  category: { id: 'cat-1', name: '工程实践', slug: 'engineering' },
  tags: [{ id: 'tag-1', name: 'TypeScript', slug: 'typescript' }],
  authorId: 'user-1',
  author: { id: 'user-1', name: '张三' },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
}

function createPublicTestRouter(initialPath: string) {
  const rootRoute = createRootRoute({
    component: () => <Outlet />,
  })

  const postsIndexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/posts/',
    validateSearch: (search) => parsePublicPostsSearch(search),
    loaderDeps: PublicPostsIndexFileRoute.options.loaderDeps,
    loader: PublicPostsIndexFileRoute.options.loader,
    component: PublicPostsIndexFileRoute.options.component,
  })

  const postDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/posts/$id',
    loader: ({ params }) => loadPublicEntryDetail(params.id),
    notFoundComponent: PublicPostDetailFileRoute.options.notFoundComponent,
    component: PublicPostDetailFileRoute.options.component,
  })

  const routeTree = rootRoute.addChildren([postsIndexRoute, postDetailRoute])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
}

describe('cms public routes integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listPublicCategoriesFnMock.mockResolvedValue([
      {
        id: 'cat-1',
        name: '工程实践',
        slug: 'engineering',
        description: null,
        postCount: 1,
      },
    ])
    listPublicTagsFnMock.mockResolvedValue([
      {
        id: 'tag-1',
        name: 'TypeScript',
        slug: 'typescript',
        postCount: 1,
      },
    ])
    listPublicPostsFnMock.mockResolvedValue({
      items: [samplePost],
      total: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    })
  })

  it('renders /posts list and syncs filter search form with URL', async () => {
    const user = userEvent.setup()
    const router = createPublicTestRouter('/posts')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(screen.getByText('TypeScript 实战')).toBeInTheDocument()
    })

    const searchInput = screen.getByPlaceholderText('搜索标题...')
    await user.type(searchInput, 'TypeScript')
    await user.click(screen.getByRole('button', { name: '筛选' }))

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        search: 'TypeScript',
      })
    })
  })

  it('renders /posts/$id detail for published entry and 404 when missing', async () => {
    getPublicEntryFnMock.mockResolvedValueOnce({
      entry: samplePost,
      isPreview: false,
    })

    const router = createPublicTestRouter('/posts/post-1')
    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: 'TypeScript 实战' }),
      ).toBeInTheDocument()
    })
    expect(screen.getByText('张三')).toBeInTheDocument()

    getPublicEntryFnMock.mockResolvedValueOnce(null)
    const missingRouter = createPublicTestRouter('/posts/missing-id')
    render(<RouterProvider router={missingRouter} />)

    await waitFor(() => {
      expect(screen.getByText('内容不存在')).toBeInTheDocument()
    })
  })
})
