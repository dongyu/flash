import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { ArrowLeftIcon, EyeIcon } from 'lucide-react'

import { MarkdownRenderer } from '#/components/cms/markdown-renderer'
import { PublicLayout } from '#/components/cms/public-layout'
import { Alert, AlertDescription, AlertTitle } from '#/components/ui/alert'
import { buttonVariants } from '#/components/ui/button'
import { getPublicEntryFn } from '#/lib/cms-public'
import { parsePublicEntryPreviewSearch } from '#/lib/cms-public-validation'
import { getPublicEntryLoaderDeps } from '#/routes/posts/$slug'
import type { PublicEntryLoaderDeps } from '#/routes/posts/$slug'

export async function loadPublicPageDetail(
  slug: string,
  deps: PublicEntryLoaderDeps,
) {
  const result = await getPublicEntryFn({
    data: {
      type: 'page',
      slug,
      preview: deps.preview,
    },
  })
  if (!result) {
    throw notFound()
  }
  return result
}

export const Route = createFileRoute('/p/$slug')({
  validateSearch: (search) => parsePublicEntryPreviewSearch(search),
  loaderDeps: getPublicEntryLoaderDeps,
  loader: ({ params, deps }) => loadPublicPageDetail(params.slug, deps),
  head: ({ loaderData }) => {
    const entry = loaderData?.entry
    if (!entry) {
      return {
        meta: [{ title: '页面未找到 · Flash' }],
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
  notFoundComponent: PublicPageNotFound,
  component: PublicStandalonePage,
})

function getPagePreviewStatusLabel(status: string): string {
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

function PublicPageNotFound() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-2xl font-bold tracking-tight">页面不存在</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          该页面可能已被删除、尚未发布，或您没有预览权限。
        </p>
        <div className="mt-6">
          <Link to="/posts" className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeftIcon className="mr-1.5 size-4" />
            前往文章列表
          </Link>
        </div>
      </div>
    </PublicLayout>
  )
}

function PublicStandalonePage() {
  const { entry, isPreview } = Route.useLoaderData()

  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl space-y-8">
        {isPreview ? (
          <Alert>
            <EyeIcon className="size-4" />
            <AlertTitle>预览模式</AlertTitle>
            <AlertDescription>
              当前页面状态为「{getPagePreviewStatusLabel(entry.status)}
              」，仅拥有内容查看权限的登录用户可见。
            </AlertDescription>
          </Alert>
        ) : null}

        <header className="space-y-3 border-b pb-6">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {entry.title}
          </h1>
          {entry.excerpt ? (
            <p className="text-lg leading-relaxed text-muted-foreground">
              {entry.excerpt}
            </p>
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
