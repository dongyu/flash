import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2Icon, SearchIcon, UploadIcon } from 'lucide-react'

import {
  MediaAssetThumbnail,
  formatMediaSize,
} from '#/components/cms/media-preview'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { listMediaAssetsFn, uploadMediaFile } from '#/lib/cms-media'
import type { MediaAssetItem } from '#/lib/cms-media'
import {
  CMS_MEDIA_ACCEPT_ATTRIBUTE,
  mediaFilterFormSchema,
  validateMediaFile,
} from '#/lib/cms-media-validation'
import type {
  MediaFilterFormValues,
  MediaTypeFilter,
} from '#/lib/cms-media-validation'

export interface MediaPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (asset: MediaAssetItem) => void
  defaultType?: MediaTypeFilter
}

export function MediaPickerDialog({
  open,
  onOpenChange,
  onSelect,
  defaultType = 'all',
}: MediaPickerDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<Array<MediaAssetItem>>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [activeFilters, setActiveFilters] = useState<MediaFilterFormValues>({
    search: '',
    type: defaultType,
  })

  const form = useForm<MediaFilterFormValues>({
    resolver: zodResolver(mediaFilterFormSchema),
    defaultValues: {
      search: '',
      type: defaultType,
    },
  })

  useEffect(() => {
    if (!open) {
      return
    }
    let cancelled = false
    setIsLoading(true)
    setErrorMessage(null)

    listMediaAssetsFn({
      data: {
        search: activeFilters.search.trim() || undefined,
        type: activeFilters.type,
        page,
        pageSize: 12,
      },
    })
      .then((result) => {
        if (cancelled) return
        setItems(result.items)
        setTotal(result.total)
        setTotalPages(result.totalPages)
      })
      .catch(() => {
        if (cancelled) return
        setErrorMessage('加载媒体列表失败，请稍后重试')
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [open, activeFilters, page])

  function handleFilterSubmit(values: MediaFilterFormValues) {
    setPage(1)
    setActiveFilters(values)
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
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
      setErrorMessage(errors.join('；'))
      return
    }

    setErrorMessage(null)
    setIsUploading(true)
    try {
      const uploaded: Array<MediaAssetItem> = []
      for (const file of validFiles) {
        try {
          uploaded.push(await uploadMediaFile(file))
        } catch (error) {
          errors.push(
            `${file.name}: ${
              error instanceof Error ? error.message : '媒体上传失败，请稍后重试'
            }`,
          )
        }
      }
      if (files.length === 1 && uploaded.length === 1 && errors.length === 0) {
        onSelect(uploaded[0])
        onOpenChange(false)
        return
      }
      if (uploaded.length > 0) {
        setPage(1)
        setActiveFilters((prev) => ({ ...prev }))
      }
      if (errors.length > 0) {
        setErrorMessage(errors.join('；'))
      }
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>选择媒体资源</DialogTitle>
          <DialogDescription>
            从媒体库中选择已有资源，或直接上传新文件。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <form
            onSubmit={form.handleSubmit(handleFilterSubmit)}
            className="flex flex-1 flex-wrap items-center gap-2"
          >
            <Controller
              control={form.control}
              name="search"
              render={({ field }) => (
                <div className="relative min-w-48 flex-1">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    {...field}
                    placeholder="搜索媒体文件..."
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
                    <SelectTrigger className="w-28">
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
            <Button type="submit" variant="outline" size="sm">
              搜索
            </Button>
          </form>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={CMS_MEDIA_ACCEPT_ATTRIBUTE}
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              size="sm"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {isUploading ? (
                <Loader2Icon className="mr-1.5 size-4 animate-spin" />
              ) : (
                <UploadIcon className="mr-1.5 size-4" />
              )}
              上传新文件
            </Button>
          </div>
        </div>

        {errorMessage && (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        <div className="max-h-96 overflow-y-auto">
          {isLoading ? (
            <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
              <Loader2Icon className="mr-2 size-4 animate-spin" />
              加载中...
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
              暂无匹配的媒体资源
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {items.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => {
                    onSelect(asset)
                    onOpenChange(false)
                  }}
                  className="group flex flex-col overflow-hidden rounded-lg border bg-card text-left transition-colors hover:border-primary"
                >
                  <MediaAssetThumbnail
                    asset={asset}
                    className="aspect-video w-full rounded-none"
                  />
                  <div className="flex flex-col gap-0.5 p-2">
                    <span className="truncate text-xs font-medium">
                      {asset.filename}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatMediaSize(asset.size)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
            <span>
              共 {total} 项 · 第 {page} / {totalPages} 页
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                上一页
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
