import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import {
  CheckIcon,
  CopyIcon,
  LayoutGridIcon,
  ListIcon,
  Loader2Icon,
  SearchIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react'

import {
  MediaAssetThumbnail,
  formatMediaSize,
  getMediaKindLabel,
} from '#/components/cms/media-preview'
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
  deleteMediaAssetFn,
  listMediaAssetsFn,
  uploadMediaFile,
} from '#/lib/cms-media'
import type { ListMediaAssetsResult, MediaAssetItem } from '#/lib/cms-media'
import { DEFAULT_MEDIA_PAGE_SIZE } from '#/lib/cms-media-service'
import {
  CMS_MEDIA_ACCEPT_ATTRIBUTE,
  mediaFilterFormSchema,
  parseMediaSearch,
  validateMediaFile,
} from '#/lib/cms-media-validation'
import type {
  MediaFilterFormValues,
  MediaSearchParams,
} from '#/lib/cms-media-validation'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'
import type { PermissionSubject } from '#/lib/permissions'

export interface MediaLoaderDeps {
  search?: string
  type?: 'image' | 'pdf' | 'video'
  page: number
}

export function ensureCmsMediaAccess(user: PermissionSubject) {
  if (!hasPermission(user, PERMISSIONS.CMS_MEDIA)) {
    throw redirect({ to: '/', replace: true })
  }
}

export function getMediaLoaderDeps({
  search,
}: {
  search: MediaSearchParams
}): MediaLoaderDeps {
  return {
    search: search.search,
    type: search.type,
    page: search.page ?? 1,
  }
}

export async function loadMediaRouteData(
  deps: MediaLoaderDeps = { page: 1 },
): Promise<{
  initialMedia: ListMediaAssetsResult
  loadError: string | null
}> {
  try {
    const initialMedia = await listMediaAssetsFn({
      data: {
        search: deps.search,
        type: deps.type,
        page: deps.page,
        pageSize: DEFAULT_MEDIA_PAGE_SIZE,
      },
    })
    return { initialMedia, loadError: null }
  } catch {
    return {
      initialMedia: {
        items: [],
        total: 0,
        page: deps.page,
        pageSize: DEFAULT_MEDIA_PAGE_SIZE,
        totalPages: 0,
      },
      loadError: '加载媒体库失败，请稍后重试',
    }
  }
}

export const Route = createFileRoute('/_authenticated/cms/media')({
  staticData: {
    breadcrumb: '媒体库',
  },
  validateSearch: (search: Record<string, unknown>): MediaSearchParams =>
    parseMediaSearch(search),
  loaderDeps: getMediaLoaderDeps,
  beforeLoad: ({ context }) => {
    ensureCmsMediaAccess(context.user)
  },
  loader: ({ deps }) => loadMediaRouteData(deps),
  component: CmsMediaLibraryPage,
})

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatCreatedAt(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date)
}

function CmsMediaLibraryPage() {
  const { initialMedia, loadError } = Route.useLoaderData()
  const searchParams = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [deletingAsset, setDeletingAsset] = useState<MediaAssetItem | null>(
    null,
  )
  const [isDeleting, setIsDeleting] = useState(false)

  const form = useForm<MediaFilterFormValues>({
    resolver: zodResolver(mediaFilterFormSchema),
    defaultValues: {
      search: searchParams.search ?? '',
      type: searchParams.type ?? 'all',
    },
  })

  useEffect(() => {
    form.reset({
      search: searchParams.search ?? '',
      type: searchParams.type ?? 'all',
    })
  }, [searchParams.search, searchParams.type, form])

  async function syncSearch(next: MediaSearchParams) {
    await navigate({
      search: parseMediaSearch(next as Record<string, unknown>),
    })
  }

  async function handleFilterSubmit(values: MediaFilterFormValues) {
    await syncSearch({
      search: values.search.trim() || undefined,
      type: values.type === 'all' ? undefined : values.type,
      page: 1,
    })
  }

  async function handleResetFilters() {
    form.reset({ search: '', type: 'all' })
    await syncSearch({})
  }

  async function handleFilesUpload(fileList: FileList | null) {
    const files = Array.from(fileList ?? [])
    if (files.length === 0) return

    const validFiles: Array<File> = []
    const errors: Array<string> = []

    for (const file of files) {
      const validation = validateMediaFile(file)
      if (!validation.valid) {
        errors.push(`${file.name}: ${validation.error}`)
      } else {
        validFiles.push(file)
      }
    }

    if (validFiles.length === 0) {
      setActionError(errors.join('；'))
      return
    }

    setActionError(null)
    setIsUploading(true)
    let uploadedCount = 0
    try {
      for (const file of validFiles) {
        try {
          await uploadMediaFile(file)
          uploadedCount += 1
        } catch (error) {
          errors.push(
            `${file.name}: ${
              error instanceof Error ? error.message : '媒体上传失败，请稍后重试'
            }`,
          )
        }
      }
      if (uploadedCount > 0) {
        await router.invalidate()
      }
      if (errors.length > 0) {
        setActionError(errors.join('；'))
      }
    } finally {
      setIsUploading(false)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files
    void handleFilesUpload(files).finally(() => {
      event.target.value = ''
    })
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragging(false)
    void handleFilesUpload(event.dataTransfer.files)
  }

  async function handleCopyUrl(asset: MediaAssetItem) {
    try {
      await navigator.clipboard.writeText(asset.url)
      setCopiedId(asset.id)
      setTimeout(() => {
        setCopiedId((current) => (current === asset.id ? null : current))
      }, 2000)
    } catch {
      setActionError('复制链接失败，请手动复制')
    }
  }

  async function handleConfirmDelete() {
    if (!deletingAsset) return
    setIsDeleting(true)
    setActionError(null)
    try {
      await deleteMediaAssetFn({ data: { id: deletingAsset.id } })
      setDeletingAsset(null)
      await router.invalidate()
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : '删除媒体资源失败，请稍后重试',
      )
      setDeletingAsset(null)
    } finally {
      setIsDeleting(false)
    }
  }

  const activePage = initialMedia.page
  const hasFilters = Boolean(searchParams.search) || Boolean(searchParams.type)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">媒体库</h1>
          <p className="text-sm text-muted-foreground">
            管理图片、PDF 文档和 MP4 视频资源（单文件上限 50MB）。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-md border p-0.5">
            <Button
              type="button"
              variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
              size="sm"
              aria-label="网格视图"
              onClick={() => setViewMode('grid')}
            >
              <LayoutGridIcon className="size-4" />
            </Button>
            <Button
              type="button"
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              size="sm"
              aria-label="列表视图"
              onClick={() => setViewMode('list')}
            >
              <ListIcon className="size-4" />
            </Button>
          </div>
          <Button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? (
              <Loader2Icon className="mr-1.5 size-4 animate-spin" />
            ) : (
              <UploadIcon className="mr-1.5 size-4" />
            )}
            上传文件
          </Button>
        </div>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label="点击或拖拽上传文件"
        onClick={() => {
          if (!isUploading) {
            fileInputRef.current?.click()
          }
        }}
        onKeyDown={(event) => {
          if (
            !isUploading &&
            (event.key === 'Enter' || event.key === ' ')
          ) {
            event.preventDefault()
            fileInputRef.current?.click()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
          isDragging
            ? 'border-primary bg-primary/5'
            : 'border-muted-foreground/25 hover:border-muted-foreground/50'
        }`}
      >
        <input
          ref={fileInputRef}
          data-testid="media-upload-input"
          type="file"
          multiple
          accept={CMS_MEDIA_ACCEPT_ATTRIBUTE}
          className="hidden"
          onClick={(event) => event.stopPropagation()}
          onChange={handleFileChange}
        />
        <UploadIcon className="mb-2 size-6 text-muted-foreground" />
        <p className="text-sm font-medium">
          点击此处选择文件，或拖拽多个文件到此处
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          支持 image/*、application/pdf、video/mp4，单文件最大 50MB，支持多选
        </p>
      </div>

      <form
        onSubmit={form.handleSubmit(handleFilterSubmit)}
        className="flex flex-wrap items-center gap-2"
      >
        <Controller
          control={form.control}
          name="search"
          render={({ field }) => (
            <div className="relative min-w-56 flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                {...field}
                placeholder="搜索文件名或描述..."
                className="pl-8"
              />
            </div>
          )}
        />
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => {
            const typeItems = [
              { value: 'all', label: '全部类型' },
              { value: 'image', label: '图片' },
              { value: 'pdf', label: 'PDF' },
              { value: 'video', label: 'MP4' },
            ]
            return (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                items={typeItems}
              >
                <SelectTrigger className="w-32">
                  <SelectValue />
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
        <Button type="submit" variant="secondary">
          筛选
        </Button>
        {hasFilters && (
          <Button type="button" variant="ghost" onClick={handleResetFilters}>
            重置
          </Button>
        )}
      </form>

      {(loadError || actionError) && (
        <Alert variant="destructive">
          <AlertDescription>{actionError ?? loadError}</AlertDescription>
        </Alert>
      )}

      {initialMedia.items.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center rounded-lg border text-sm text-muted-foreground">
          暂无媒体资源
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {initialMedia.items.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col overflow-hidden rounded-lg border bg-card"
            >
              <MediaAssetThumbnail
                asset={asset}
                className="aspect-video w-full rounded-none"
              />
              <div className="flex flex-1 flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="truncate text-sm font-medium">
                    {asset.filename}
                  </span>
                  <Badge variant="outline">
                    {getMediaKindLabel(asset.mimeType)}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{formatMediaSize(asset.size)}</span>
                  <span>{formatCreatedAt(asset.createdAt)}</span>
                </div>
                <div className="mt-auto flex items-center gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => void handleCopyUrl(asset)}
                  >
                    {copiedId === asset.id ? (
                      <CheckIcon className="mr-1 size-3.5" />
                    ) : (
                      <CopyIcon className="mr-1 size-3.5" />
                    )}
                    {copiedId === asset.id ? '已复制' : '复制链接'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="删除"
                    onClick={() => setDeletingAsset(asset)}
                  >
                    <Trash2Icon className="size-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="divide-y rounded-lg border">
          {initialMedia.items.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <MediaAssetThumbnail asset={asset} className="size-12 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {asset.filename}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {asset.mimeType} · {formatMediaSize(asset.size)} ·{' '}
                    {formatCreatedAt(asset.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyUrl(asset)}
                >
                  {copiedId === asset.id ? (
                    <CheckIcon className="mr-1 size-3.5" />
                  ) : (
                    <CopyIcon className="mr-1 size-3.5" />
                  )}
                  {copiedId === asset.id ? '已复制' : '复制链接'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="删除"
                  onClick={() => setDeletingAsset(asset)}
                >
                  <Trash2Icon className="size-3.5 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {initialMedia.totalPages > 1 && (
        <div className="flex items-center justify-between border-t pt-4 text-sm text-muted-foreground">
          <span>
            共 {initialMedia.total} 项 · 第 {activePage} /{' '}
            {initialMedia.totalPages} 页
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={activePage <= 1}
              onClick={() =>
                void syncSearch({
                  ...searchParams,
                  page: Math.max(1, activePage - 1),
                })
              }
            >
              上一页
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={activePage >= initialMedia.totalPages}
              onClick={() =>
                void syncSearch({
                  ...searchParams,
                  page: activePage + 1,
                })
              }
            >
              下一页
            </Button>
          </div>
        </div>
      )}

      <AlertDialog
        open={Boolean(deletingAsset)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setDeletingAsset(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除媒体资源</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除「{deletingAsset?.filename}」吗？如果该资源正在被文章或页面引用，系统将阻止删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault()
                void handleConfirmDelete()
              }}
            >
              {isDeleting ? '删除中...' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
