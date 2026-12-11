import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  CalendarIcon,
  EyeIcon,
  TagIcon,
  UserIcon,
} from 'lucide-react'

import { MarkdownRenderer } from '#/components/cms/markdown-renderer'
import { PublicLayout } from '#/components/cms/public-layout'
import { Alert, AlertDescription, AlertTitle } from '#/components/ui/alert'
import { Badge } from '#/components/ui/badge'
import { buttonVariants } from '#/components/ui/button'
import { getPublicEntryFn } from '#/lib/cms-public'
import { parsePublicEntryPreviewSearch } from '#/lib/cms-public-validation'
import type { PublicEntryPreviewSearchParams } from '#/lib/cms-public-validation'

export interface PublicEntryLoaderDeps {
  preview: boolean
}

export function getPublicEntryLoaderDeps({
  search,
}: {
  search: PublicEntryPreviewSearchParams
}): PublicEntryLoaderDeps {
  return {
    preview: Boolean(search.preview),
  }
}

export async function loadPublicPostDetail(
  slug: string,
  deps: PublicEntryLoaderDeps,
) {
  const result = await getPublicEntryFn({
    data: {
      type: 'post',
      slug,
      preview: deps.preview,
    },
  })
  if (!result) {
    throw notFound()
  }
  return result
}

export const Route = createFileRoute('/posts/$slug')({
  validateSearch: (search) => parsePublicEntryPreviewSearch(search),
  loaderDeps: getPublicEntryLoaderDeps,
  loader: ({ params, deps }) => loadPublicPostDetail(params.slug, deps),
  head: ({ loaderData }) => {
    const entry = loaderData?.entry
    if (!entry) {
      return {
        meta: [{ title: '文章未找到 · Flash' }],
      }
    }
    const title = entry.metaTitle || entry.title
    const description = entry.metaDescription || entry.excerpt || ''
    return {
      meta: [
        { title },
        ...(description ? [{ name: 'description', content: description }] : []),
        ...(loaderData.isPreview
          ? [{ name: 'robots', content: 'noindex, nofollow' }]
          : []),
      ],
    }
  },
  notFoundComponent: PublicPostNotFound,
  component: PublicPostDetailPage,
})

function formatEntryDate(iso: string | null): string {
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

function getPreviewStatusLabel(status: string): string {
  switch (status) {
    case 'draft':
      return '草稿'
    case 'archived':
      return '已归档'
    case 'published':
      return '定时发布（未到发布时间）'
    default:
      return status
  }
}

function PublicPostNotFound() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-2xl font-bold tracking-tight">文章不存在</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          该文章可能已被删除、尚未发布，或您没有预览权限。
        </p>
        <div className="mt-6">
          <Link to="/posts" className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeftIcon className="mr-1.5 size-4" />
            返回文章列表
          </Link>
        </div>
      </div>
    </PublicLayout>
  )
}

function PublicPostDetailPage() {
  const { entry, isPreview } = Route.useLoaderData()
  const displayDate = formatEntryDate(entry.publishedAt ?? entry.createdAt)

  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl space-y-8">
        <div>
          <Link
            to="/posts"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeftIcon className="size-4" />
            返回文章列表
          </Link>
        </div>

        {isPreview ? (
          <Alert>
            <EyeIcon className="size-4" />
            <AlertTitle>预览模式</AlertTitle>
            <AlertDescription>
              当前文章状态为「{getPreviewStatusLabel(entry.status)}
              」，仅拥有内容查看权限的登录用户可见。
            </AlertDescription>
          </Alert>
        ) : null}

        <header className="space-y-4 border-b pb-6">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {entry.category ? (
              <Link to="/posts" search={{ category: entry.category.slug }}>
                <Badge variant="secondary">{entry.category.name}</Badge>
              </Link>
            ) : null}
            {displayDate ? (
              <span className="inline-flex items-center gap-1">
                <CalendarIcon className="size-4" />
                {displayDate}
              </span>
            ) : null}
            {entry.author ? (
              <span className="inline-flex items-center gap-1">
                <UserIcon className="size-4" />
                {entry.author.name}
              </span>
            ) : null}
          </div>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {entry.title}
          </h1>

          {entry.excerpt ? (
            <p className="text-lg leading-relaxed text-muted-foreground">
              {entry.excerpt}
            </p>
          ) : null}

          {entry.tags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <TagIcon className="size-3.5 text-muted-foreground" />
              {entry.tags.map((tag) => (
                <Link key={tag.id} to="/posts" search={{ tag: tag.slug }}>
                  <Badge variant="outline" className="text-xs">
                    #{tag.name}
                  </Badge>
                </Link>
              ))}
            </div>
          ) : null}
        </header>

        {entry.coverAsset ? (
          <div className="overflow-hidden rounded-xl border bg-muted">
            <img
              src={entry.coverAsset.url}
              alt={entry.coverAsset.alt ?? entry.title}
              className="max-h-[420px] w-full object-cover"
            />
          </div>
        ) : null}

        <MarkdownRenderer content={entry.content} />
      </article>
    </PublicLayout>
  )
}
