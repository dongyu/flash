import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Link,
  createFileRoute,
  redirect,
  useRouteContext,
  useRouter,
} from '@tanstack/react-router'
import {
  ExternalLinkIcon,
  FileTextIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react'

import { buildEntryPreviewHref } from '#/components/cms/entry-editor'
import { Alert, AlertDescription } from '#/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import { Badge } from '#/components/ui/badge'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { deleteCmsEntryFn, listCmsEntriesFn } from '#/lib/cms-entry'
import type { CmsEntryRecord } from '#/lib/cms-entry'
import {
  DEFAULT_CMS_ENTRIES_PAGE_SIZE,
  cmsEntriesFilterFormSchema,
  parseCmsEntriesSearch,
} from '#/lib/cms-entry-validation'
import type {
  CmsEntriesFilterFormValues,
  CmsEntriesSearchParams,
} from '#/lib/cms-entry-validation'
import { listCategoriesFn } from '#/lib/cms-taxonomy'
import { getErrorMessage } from '#/lib/error-message'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'
import type { PermissionSubject } from '#/lib/permissions'

export interface EntriesLoaderDeps {
  search?: string
  type?: 'post' | 'page'
  status?: 'draft' | 'published' | 'archived'
  categoryId?: string
  page: number
}

export function ensureCmsReadAccess(user: PermissionSubject) {
  if (!hasPermission(user, PERMISSIONS.CMS_READ)) {
    throw redirect({ to: '/', replace: true })
  }
}

export function getEntriesLoaderDeps({
  search,
}: {
  search: CmsEntriesSearchParams
}): EntriesLoaderDeps {
  return {
    search: search.search,
    type: search.type,
    status: search.status,
    categoryId: search.categoryId,
    page: search.page ?? 1,
  }
}

export async function loadCmsEntriesData(deps: EntriesLoaderDeps) {
  const [entriesResult, categories] = await Promise.all([
    listCmsEntriesFn({
      data: {
        search: deps.search,
        type: deps.type,
        status: deps.status,
        categoryId: deps.categoryId,
        page: deps.page,
        pageSize: DEFAULT_CMS_ENTRIES_PAGE_SIZE,
      },
    }),
    listCategoriesFn(),
  ])
  return {
    entriesResult,
    categories,
  }
}

export const Route = createFileRoute('/_authenticated/cms/entries/')({
  staticData: {
    breadcrumb: '内容管理',
  },
  validateSearch: parseCmsEntriesSearch,
  loaderDeps: getEntriesLoaderDeps,
  beforeLoad: ({ context }) => {
    ensureCmsReadAccess(context.user)
  },
  loader: ({ deps }) => loadCmsEntriesData(deps),
  component: CmsEntriesIndexPage,
})

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function formatDate(value: string | null) {
  if (!value) {
    return '-'
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? '-' : dateFormatter.format(parsed)
}

function getStatusBadge(status: CmsEntryRecord['status']) {
  switch (status) {
    case 'published':
      return <Badge>已发布</Badge>
    case 'archived':
      return <Badge variant="secondary">已归档</Badge>
    default:
      return <Badge variant="outline">草稿</Badge>
  }
}

function CmsEntriesIndexPage() {
  const router = useRouter()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const { user } = useRouteContext({ from: '/_authenticated' })
  const { entriesResult, categories } = Route.useLoaderData()

  const canWrite = hasPermission(user, PERMISSIONS.CMS_WRITE)
  const canPublish = hasPermission(user, PERMISSIONS.CMS_PUBLISH)
  const [deleteTarget, setDeleteTarget] = useState<CmsEntryRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const filterForm = useForm<CmsEntriesFilterFormValues>({
    resolver: zodResolver(cmsEntriesFilterFormSchema),
    defaultValues: {
      search: search.search ?? '',
      type: search.type ?? 'all',
      status: search.status ?? 'all',
      categoryId: search.categoryId ?? 'all',
    },
  })

  useEffect(() => {
    filterForm.reset({
      search: search.search ?? '',
      type: search.type ?? 'all',
      status: search.status ?? 'all',
      categoryId: search.categoryId ?? 'all',
    })
  }, [
    filterForm,
    search.categoryId,
    search.search,
    search.status,
    search.type,
  ])

  async function handleFilterSubmit(values: CmsEntriesFilterFormValues) {
    await navigate({
      search: {
        ...(values.search.trim() ? { search: values.search.trim() } : {}),
        ...(values.type !== 'all' ? { type: values.type } : {}),
        ...(values.status !== 'all' ? { status: values.status } : {}),
        ...(values.categoryId && values.categoryId !== 'all'
          ? { categoryId: values.categoryId }
          : {}),
      },
    })
  }

  async function handleResetFilters() {
    filterForm.reset({
      search: '',
      type: 'all',
      status: 'all',
      categoryId: 'all',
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

  async function handleConfirmDelete() {
    if (!deleteTarget) {
      return
    }
    setIsDeleting(true)
    setActionError(null)
    try {
      await deleteCmsEntryFn({ data: { id: deleteTarget.id } })
      setDeleteTarget(null)
      await router.invalidate()
    } catch (error) {
      setActionError(getErrorMessage(error, '删除内容失败，请稍后重试'))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">内容管理</h1>
          <p className="text-sm text-muted-foreground">
            管理文章（Post）与独立页面（Page），支持草稿、定时发布与归档。
          </p>
        </div>

        {canWrite ? (
          <Link to="/cms/entries/new" className={buttonVariants()}>
            <PlusIcon className="mr-1.5 size-4" />
            新建内容
          </Link>
        ) : null}
      </div>

      {actionError ? (
        <Alert variant="destructive">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      <form
        onSubmit={filterForm.handleSubmit(handleFilterSubmit)}
        className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3"
      >
        <Controller
          control={filterForm.control}
          name="search"
          render={({ field }) => (
            <div className="relative min-w-[220px] flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="搜索标题或 Slug..."
                className="pl-8"
                {...field}
              />
            </div>
          )}
        />

        <Controller
          control={filterForm.control}
          name="type"
          render={({ field }) => {
            const typeItems = [
              { value: 'all', label: '全部类型' },
              { value: 'post', label: '文章' },
              { value: 'page', label: '页面' },
            ]
            return (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                items={typeItems}
              >
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="类型" />
                </SelectTrigger>
                <SelectContent>
                  {typeItems.map((item) => (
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
          control={filterForm.control}
          name="status"
          render={({ field }) => {
            const statusItems = [
              { value: 'all', label: '全部状态' },
              { value: 'draft', label: '草稿' },
              { value: 'published', label: '已发布' },
              { value: 'archived', label: '已归档' },
            ]
            return (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                items={statusItems}
              >
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="状态" />
                </SelectTrigger>
                <SelectContent>
                  {statusItems.map((item) => (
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
          control={filterForm.control}
          name="categoryId"
          render={({ field }) => {
            const categoryItems = [
              { value: 'all', label: '全部分类' },
              ...categories.map((cat) => ({
                value: cat.id,
                label: cat.name,
              })),
            ]
            return (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                items={categoryItems}
              >
                <SelectTrigger className="w-[160px]">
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

        <Button type="submit" variant="secondary">
          筛选
        </Button>
        <Button type="button" variant="ghost" onClick={handleResetFilters}>
          重置
        </Button>
      </form>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>标题</TableHead>
              <TableHead>类型</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>分类</TableHead>
              <TableHead>更新时间</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entriesResult.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center">
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <FileTextIcon className="size-8 opacity-40" />
                    <span>暂无符合条件的内容</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              entriesResult.items.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <Link
                        to="/cms/entries/$entryId"
                        params={{ entryId: entry.id }}
                        className="font-medium hover:underline"
                      >
                        {entry.title}
                      </Link>
                      <span className="font-mono text-xs text-muted-foreground">
                        /{entry.type === 'post' ? 'posts' : 'p'}/{entry.slug}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {entry.type === 'post' ? '文章' : '页面'}
                    </Badge>
                  </TableCell>
                  <TableCell>{getStatusBadge(entry.status)}</TableCell>
                  <TableCell>{entry.category?.name ?? '-'}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDate(entry.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <a
                        href={buildEntryPreviewHref(entry.type, entry.slug)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          variant: 'ghost',
                          size: 'sm',
                        })}
                      >
                        <ExternalLinkIcon className="mr-1 size-3.5" />
                        预览
                      </a>

                      <Link
                        to="/cms/entries/$entryId"
                        params={{ entryId: entry.id }}
                        className={buttonVariants({
                          variant: 'ghost',
                          size: 'sm',
                        })}
                      >
                        <PencilIcon className="mr-1 size-3.5" />
                        {canWrite ? '编辑' : '查看'}
                      </Link>

                      {canPublish ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(entry)}
                        >
                          <Trash2Icon className="mr-1 size-3.5" />
                          删除
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {entriesResult.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            共 {entriesResult.total} 条，第 {entriesResult.page} /{' '}
            {entriesResult.totalPages} 页
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={entriesResult.page <= 1}
              onClick={() => handlePageChange(entriesResult.page - 1)}
            >
              上一页
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={entriesResult.page >= entriesResult.totalPages}
              onClick={() => handlePageChange(entriesResult.page + 1)}
            >
              下一页
            </Button>
          </div>
        </div>
      ) : null}

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setDeleteTarget(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除内容</AlertDialogTitle>
            <AlertDialogDescription>
              确定要永久删除「{deleteTarget?.title}」吗？此操作无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
            >
              {isDeleting ? (
                <Loader2Icon className="mr-1.5 size-4 animate-spin" />
              ) : null}
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
