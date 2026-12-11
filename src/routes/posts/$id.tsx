import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { ArrowLeftIcon, CalendarIcon, TagIcon, UserIcon } from 'lucide-react'

import { ContentRenderer } from '#/components/cms/content-renderer'
import { PublicLayout } from '#/components/cms/public-layout'
import { Badge } from '#/components/ui/badge'
import { buttonVariants } from '#/components/ui/button'
import { getPublicEntryFn } from '#/lib/cms-public'
import { buildPublicEntryHead } from '#/lib/cms-public-head'

export async function loadPublicEntryDetail(id: string) {
  const result = await getPublicEntryFn({ data: { id } })
  if (!result) {
    throw notFound()
  }
  return result
}

export const Route = createFileRoute('/posts/$id')({
  loader: ({ params }) => loadPublicEntryDetail(params.id),
  head: ({ loaderData }) =>
    buildPublicEntryHead(loaderData, '内容未找到 · Flash'),
  notFoundComponent: PublicEntryNotFound,
  component: PublicEntryDetailPage,
})

function formatDisplayDate(iso: string) {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) {
    return iso
  }
  return parsed.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function PublicEntryNotFound() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-2xl font-bold tracking-tight">内容不存在</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          该内容可能已被删除或尚未发布。
        </p>
        <div className="mt-6">
          <Link to="/posts" className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeftIcon className="mr-1.5 size-4" />
            返回列表
          </Link>
        </div>
      </div>
    </PublicLayout>
  )
}

function PublicEntryDetailPage() {
  const { entry } = Route.useLoaderData()

  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl space-y-8">
        <div>
          <Link
            to="/posts"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeftIcon className="size-4" />
            返回列表
          </Link>
        </div>

        <header className="space-y-4 border-b pb-6">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {entry.category ? (
              <Badge variant="secondary">{entry.category.name}</Badge>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <CalendarIcon className="size-3.5" />
              {formatDisplayDate(entry.updatedAt)}
            </span>
            {entry.author ? (
              <span className="inline-flex items-center gap-1">
                <UserIcon className="size-3.5" />
                {entry.author.name}
              </span>
            ) : null}
          </div>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {entry.title}
          </h1>

          {entry.tags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <TagIcon className="size-3.5 text-muted-foreground" />
              {entry.tags.map((tag) => (
                <Link
                  key={tag.id}
                  to="/posts"
                  search={{ tag: tag.slug }}
                  className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  #{tag.name}
                </Link>
              ))}
            </div>
          ) : null}
        </header>

        <ContentRenderer content={entry.content} />
      </article>
    </PublicLayout>
  )
}
