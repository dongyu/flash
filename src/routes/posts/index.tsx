import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CalendarIcon, SearchIcon, TagIcon, UserIcon } from 'lucide-react'

import { PublicLayout } from '#/components/cms/public-layout'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import {
  listPublicCategoriesFn,
  listPublicPostsFn,
  listPublicTagsFn,
} from '#/lib/cms-public'
import {
  DEFAULT_PUBLIC_POSTS_PAGE_SIZE,
  parsePublicPostsSearch,
  publicPostsFilterFormSchema,
} from '#/lib/cms-public-validation'
import type {
  PublicPostsFilterFormValues,
  PublicPostsSearchParams,
} from '#/lib/cms-public-validation'

export interface PublicPostsLoaderDeps {
  search?: string
  category?: string
  tag?: string
  page: number
}

export function getPublicPostsLoaderDeps({
  search,
}: {
  search: PublicPostsSearchParams
}): PublicPostsLoaderDeps {
  return {
    search: search.search,
    category: search.category,
    tag: search.tag,
    page: search.page ?? 1,
  }
}

export async function loadPublicPostsData(deps: PublicPostsLoaderDeps) {
  const [postsResult, categories, tags] = await Promise.all([
    listPublicPostsFn({
      data: {
        search: deps.search,
        category: deps.category,
        tag: deps.tag,
        page: deps.page,
        pageSize: DEFAULT_PUBLIC_POSTS_PAGE_SIZE,
      },
    }),
    listPublicCategoriesFn(),
    listPublicTagsFn(),
  ])

  return {
    postsResult,
    categories,
    tags,
  }
}

export const Route = createFileRoute('/posts/')({
  validateSearch: (search) => parsePublicPostsSearch(search),
  loaderDeps: getPublicPostsLoaderDeps,
  loader: ({ deps }) => loadPublicPostsData(deps),
  head: () => ({
    meta: [
      { title: '文章列表 · Flash' },
      { name: 'description', content: '浏览已发布的文章与技术分享' },
    ],
  }),
  component: PublicPostsIndexPage,
})

function formatPublicDate(iso: string | null): string {
  if (!iso) {
    return ''
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function PublicPostsIndexPage() {
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const { postsResult, categories, tags } = Route.useLoaderData()

  const filterForm = useForm<PublicPostsFilterFormValues>({
    resolver: zodResolver(publicPostsFilterFormSchema),
    defaultValues: {
      search: search.search ?? '',
      category: search.category ?? 'all',
      tag: search.tag ?? 'all',
    },
  })

  useEffect(() => {
    filterForm.reset({
      search: search.search ?? '',
      category: search.category ?? 'all',
      tag: search.tag ?? 'all',
    })
  }, [filterForm, search.category, search.search, search.tag])

  async function handleFilterSubmit(values: PublicPostsFilterFormValues) {
    await navigate({
      search: {
        ...(values.search.trim() ? { search: values.search.trim() } : {}),
        ...(values.category && values.category !== 'all'
          ? { category: values.category }
          : {}),
        ...(values.tag && values.tag !== 'all' ? { tag: values.tag } : {}),
      },
    })
  }

  async function handleResetFilters() {
    filterForm.reset({
      search: '',
      category: 'all',
      tag: 'all',
    })
    await navigate({ search: {} })
  }

  async function handlePageChange(nextPage: number) {
    await navigate({
      search: {
        ...search,
        ...(nextPage > 1 ? { page: nextPage } : { page: undefined }),
      },
    })
  }

  const hasActiveFilters = Boolean(
    search.search || search.category || search.tag,
  )

  return (
    <PublicLayout>
      <div className="space-y-8">
        <div className="space-y-2 border-b pb-6">
          <h1 className="text-3xl font-bold tracking-tight">文章列表</h1>
          <p className="text-muted-foreground">
            探索最新发布的文章、教程与记录。
          </p>
        </div>

        <form
          onSubmit={filterForm.handleSubmit(handleFilterSubmit)}
          className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[1fr_180px_180px_auto]"
        >
          <Controller
            name="search"
            control={filterForm.control}
            render={({ field }) => (
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  {...field}
                  aria-label="搜索文章"
                  placeholder="搜索标题或摘要..."
                  className="pl-9"
                />
              </div>
            )}
          />

          <Controller
            name="category"
            control={filterForm.control}
            render={({ field }) => {
              const categoryItems = [
                { value: 'all', label: '全部分类' },
                ...categories.map((category) => ({
                  value: category.slug,
                  label: `${category.name} (${category.postCount})`,
                })),
              ]
              return (
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value)
                  }}
                  items={categoryItems}
                >
                  <SelectTrigger aria-label="按分类筛选">
                    <SelectValue placeholder="全部分类" />
                  </SelectTrigger>
                  <SelectContent>
                    {categoryItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )
            }}
          />

          <Controller
            name="tag"
            control={filterForm.control}
            render={({ field }) => {
              const tagItems = [
                { value: 'all', label: '全部标签' },
                ...tags.map((tag) => ({
                  value: tag.slug,
                  label: `#${tag.name} (${tag.postCount})`,
                })),
              ]
              return (
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value)
                  }}
                  items={tagItems}
                >
                  <SelectTrigger aria-label="按标签筛选">
                    <SelectValue placeholder="全部标签" />
                  </SelectTrigger>
                  <SelectContent>
                    {tagItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )
            }}
          />

          <div className="flex items-center gap-2">
            <Button type="submit">筛选</Button>
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                onClick={handleResetFilters}
              >
                重置
              </Button>
            ) : null}
          </div>
        </form>

        {postsResult.items.length === 0 ? (
          <div className="rounded-lg border border-dashed py-16 text-center">
            <p className="text-base font-medium">暂无符合条件的文章</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {hasActiveFilters
                ? '请尝试调整搜索关键词或清除筛选条件。'
                : '暂时还没有已发布的文章。'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {postsResult.items.map((post) => {
              const displayDate = formatPublicDate(
                post.publishedAt ?? post.createdAt,
              )
              return (
                <article
                  key={post.id}
                  className="group overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/20"
                >
                  <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                    <div className="flex flex-col justify-between p-6">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {post.category ? (
                            <Link
                              to="/posts"
                              search={{ category: post.category.slug }}
                            >
                              <Badge variant="secondary">
                                {post.category.name}
                              </Badge>
                            </Link>
                          ) : null}
                          {displayDate ? (
                            <span className="inline-flex items-center gap-1">
                              <CalendarIcon className="size-3.5" />
                              {displayDate}
                            </span>
                          ) : null}
                          {post.author ? (
                            <span className="inline-flex items-center gap-1">
                              <UserIcon className="size-3.5" />
                              {post.author.name}
                            </span>
                          ) : null}
                        </div>

                        <h2 className="text-xl font-semibold tracking-tight">
                          <Link
                            to="/posts/$slug"
                            params={{ slug: post.slug }}
                            className="hover:underline"
                          >
                            {post.title}
                          </Link>
                        </h2>

                        {post.excerpt ? (
                          <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                            {post.excerpt}
                          </p>
                        ) : null}
                      </div>

                      {post.tags.length > 0 ? (
                        <div className="mt-4 flex flex-wrap items-center gap-1.5">
                          <TagIcon className="size-3.5 text-muted-foreground" />
                          {post.tags.map((tag) => (
                            <Link
                              key={tag.id}
                              to="/posts"
                              search={{ tag: tag.slug }}
                            >
                              <Badge variant="outline" className="text-xs">
                                #{tag.name}
                              </Badge>
                            </Link>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    {post.coverAsset ? (
                      <Link
                        to="/posts/$slug"
                        params={{ slug: post.slug }}
                        className="block sm:w-56"
                      >
                        <img
                          src={post.coverAsset.url}
                          alt={post.coverAsset.alt ?? post.title}
                          className="h-48 w-full object-cover sm:h-full"
                        />
                      </Link>
                    ) : null}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {postsResult.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t pt-6">
            <p className="text-sm text-muted-foreground">
              共 {postsResult.total} 篇文章 · 第 {postsResult.page} /{' '}
              {postsResult.totalPages} 页
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={postsResult.page <= 1}
                onClick={() => handlePageChange(postsResult.page - 1)}
              >
                上一页
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={postsResult.page >= postsResult.totalPages}
                onClick={() => handlePageChange(postsResult.page + 1)}
              >
                下一页
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </PublicLayout>
  )
}
