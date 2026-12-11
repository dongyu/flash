import { useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useRouter } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  BoldIcon,
  CodeIcon,
  ExternalLinkIcon,
  Heading2Icon,
  ImageIcon,
  ItalicIcon,
  LinkIcon,
  Loader2Icon,
  SaveIcon,
  Trash2Icon,
} from 'lucide-react'

import { MarkdownRenderer } from '#/components/cms/markdown-renderer'
import { MediaPickerDialog } from '#/components/cms/media-picker-dialog'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Badge } from '#/components/ui/badge'
import { Button, buttonVariants } from '#/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { Checkbox } from '#/components/ui/checkbox'
import { Field, FieldError, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { Textarea } from '#/components/ui/textarea'
import { createCmsEntryFn, updateCmsEntryFn } from '#/lib/cms-entry'
import type { CmsEntryCoverAssetSummary, CmsEntryRecord } from '#/lib/cms-entry'
import {
  cmsEntryFormSchema,
  slugifyEntryTitle,
} from '#/lib/cms-entry-validation'
import type { CmsEntryFormValues } from '#/lib/cms-entry-validation'
import type { MediaAssetItem } from '#/lib/cms-media'
import type { CmsCategoryRecord, CmsTagRecord } from '#/lib/cms-taxonomy'
import { getErrorMessage } from '#/lib/error-message'

export interface EntryEditorProps {
  mode: 'create' | 'edit'
  entry?: CmsEntryRecord
  categories: Array<CmsCategoryRecord>
  tags: Array<CmsTagRecord>
  canWrite: boolean
  canPublish: boolean
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) {
    return ''
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromDatetimeLocalValue(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

export function buildEntryPreviewHref(type: 'post' | 'page', slug: string): string {
  return type === 'post'
    ? `/posts/${encodeURIComponent(slug)}?preview=true`
    : `/p/${encodeURIComponent(slug)}?preview=true`
}

export function EntryEditor({
  mode,
  entry,
  categories,
  tags,
  canWrite,
  canPublish,
}: EntryEditorProps) {
  const router = useRouter()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [slugTouched, setSlugTouched] = useState(Boolean(entry?.slug))
  const [coverPreview, setCoverPreview] =
    useState<CmsEntryCoverAssetSummary | null>(entry?.coverAsset ?? null)
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    'inline' | 'cover' | null
  >(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null)

  const form = useForm<CmsEntryFormValues>({
    resolver: zodResolver(cmsEntryFormSchema),
    defaultValues: {
      type: entry?.type ?? 'post',
      title: entry?.title ?? '',
      slug: entry?.slug ?? '',
      excerpt: entry?.excerpt ?? '',
      content: entry?.content ?? '',
      status: entry?.status ?? 'draft',
      publishedAt: toDatetimeLocalValue(entry?.publishedAt),
      categoryId: entry?.categoryId ?? '',
      tagIds: entry?.tags.map((tag) => tag.id) ?? [],
      coverAssetId: entry?.coverAssetId ?? null,
      metaTitle: entry?.metaTitle ?? '',
      metaDescription: entry?.metaDescription ?? '',
    },
  })

  const watchedContent = form.watch('content')
  const watchedType = form.watch('type')
  const watchedSlug = form.watch('slug')
  const watchedTitle = form.watch('title')
  const watchedStatus = form.watch('status')
  const isPublishedEntryWithoutPublishPerm =
    !canPublish && entry?.status === 'published'

  function insertMarkdownSnippet(
    before: string,
    after = '',
    placeholder = '文本',
  ) {
    const textarea = textareaRef.current
    const current = form.getValues('content')
    if (!textarea) {
      form.setValue('content', `${current}${before}${placeholder}${after}`, {
        shouldDirty: true,
      })
      return
    }

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = current.slice(start, end) || placeholder
    const nextValue =
      current.slice(0, start) +
      before +
      selected +
      after +
      current.slice(end)

    form.setValue('content', nextValue, { shouldDirty: true })

    requestAnimationFrame(() => {
      textarea.focus()
      const cursorStart = start + before.length
      const cursorEnd = cursorStart + selected.length
      textarea.setSelectionRange(cursorStart, cursorEnd)
    })
  }

  function handleMediaSelected(asset: MediaAssetItem) {
    if (mediaPickerTarget === 'cover') {
      form.setValue('coverAssetId', asset.id, { shouldDirty: true })
      setCoverPreview({
        id: asset.id,
        url: asset.url,
        filename: asset.filename,
        alt: asset.alt,
      })
      return
    }

    if (mediaPickerTarget === 'inline') {
      const altText = asset.alt?.trim() || asset.filename
      insertMarkdownSnippet(`![${altText}](${asset.url})`, '', '')
    }
  }

  async function onSubmit(values: CmsEntryFormValues) {
    if (!canWrite) {
      return
    }
    setSubmitError(null)
    setSubmitSuccess(null)

    const payload = {
      type: values.type,
      title: values.title.trim(),
      slug: values.slug.trim() || null,
      excerpt: values.excerpt.trim() || null,
      content: values.content,
      status: values.status,
      publishedAt: fromDatetimeLocalValue(values.publishedAt),
      categoryId: values.categoryId.trim() || null,
      tagIds: values.tagIds,
      coverAssetId: values.coverAssetId,
      metaTitle: values.metaTitle.trim() || null,
      metaDescription: values.metaDescription.trim() || null,
    }

    try {
      if (mode === 'create') {
        const created = await createCmsEntryFn({ data: payload })
        await router.navigate({
          to: '/cms/entries/$entryId',
          params: { entryId: created.id },
        })
      } else if (entry) {
        const updated = await updateCmsEntryFn({
          data: {
            id: entry.id,
            ...payload,
          },
        })
        form.reset({
          type: updated.type,
          title: updated.title,
          slug: updated.slug,
          excerpt: updated.excerpt ?? '',
          content: updated.content,
          status: updated.status,
          publishedAt: toDatetimeLocalValue(updated.publishedAt),
          categoryId: updated.categoryId ?? '',
          tagIds: updated.tags.map((tag) => tag.id),
          coverAssetId: updated.coverAssetId,
          metaTitle: updated.metaTitle ?? '',
          metaDescription: updated.metaDescription ?? '',
        })
        setCoverPreview(updated.coverAsset)
        setSubmitSuccess('内容已保存')
        await router.invalidate()
      }
    } catch (error) {
      setSubmitError(getErrorMessage(error, '保存失败，请稍后重试'))
    }
  }

  const previewSlug = watchedSlug.trim() || entry?.slug
  const canPreview = Boolean(previewSlug)

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-1 flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-3">
          <Link
            to="/cms/entries"
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            <ArrowLeftIcon className="mr-1.5 size-4" />
            返回列表
          </Link>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {mode === 'create' ? '新建内容' : '编辑内容'}
            </h1>
          </div>
          {entry ? (
            <Badge variant="outline">
              {entry.status === 'published'
                ? '已发布'
                : entry.status === 'archived'
                  ? '已归档'
                  : '草稿'}
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {canPreview && previewSlug ? (
            <a
              href={buildEntryPreviewHref(watchedType, previewSlug)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ExternalLinkIcon className="mr-1.5 size-4" />
              预览
            </a>
          ) : null}

          {canWrite ? (
            <Button
              type="submit"
              size="sm"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? (
                <Loader2Icon className="mr-1.5 size-4 animate-spin" />
              ) : (
                <SaveIcon className="mr-1.5 size-4" />
              )}
              保存内容
            </Button>
          ) : null}
        </div>
      </div>

      {submitError ? (
        <Alert variant="destructive">
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      ) : null}

      {submitSuccess ? (
        <Alert>
          <AlertDescription>{submitSuccess}</AlertDescription>
        </Alert>
      ) : null}

      {!canPublish ? (
        <Alert>
          <AlertDescription>
            当前角色无发布权限（cms:publish），仅可保存草稿或编辑正文，无法发布、定时发布或归档内容。
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Controller
              control={form.control}
              name="title"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="entry-title">标题</FieldLabel>
                  <Input
                    id="entry-title"
                    placeholder="输入文章或页面标题..."
                    disabled={!canWrite}
                    {...field}
                    onChange={(event) => {
                      field.onChange(event)
                      if (!slugTouched && mode === 'create') {
                        form.setValue(
                          'slug',
                          event.target.value.trim()
                            ? slugifyEntryTitle(event.target.value)
                            : '',
                        )
                      }
                    }}
                  />
                  {fieldState.error ? (
                    <FieldError errors={[fieldState.error]} />
                  ) : null}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="slug"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <div className="flex items-center justify-between">
                    <FieldLabel htmlFor="entry-slug">URL Slug</FieldLabel>
                    {canWrite ? (
                      <button
                        type="button"
                        className="text-xs text-muted-foreground underline hover:text-foreground"
                        onClick={() => {
                          setSlugTouched(true)
                          form.setValue(
                            'slug',
                            watchedTitle.trim()
                              ? slugifyEntryTitle(watchedTitle)
                              : '',
                            { shouldDirty: true },
                          )
                        }}
                      >
                        从标题生成
                      </button>
                    ) : null}
                  </div>
                  <Input
                    id="entry-slug"
                    placeholder="auto-generated-slug"
                    disabled={!canWrite}
                    {...field}
                    onChange={(event) => {
                      setSlugTouched(true)
                      field.onChange(event)
                    }}
                  />
                  {fieldState.error ? (
                    <FieldError errors={[fieldState.error]} />
                  ) : null}
                </Field>
              )}
            />
          </div>

          <div className="overflow-hidden rounded-lg border bg-card">
            <div className="flex flex-wrap items-center gap-1 border-b bg-muted/30 px-2 py-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canWrite}
                onClick={() => insertMarkdownSnippet('**', '**', '加粗文本')}
              >
                <BoldIcon className="mr-1 size-4" />
                加粗
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canWrite}
                onClick={() => insertMarkdownSnippet('*', '*', '斜体文本')}
              >
                <ItalicIcon className="mr-1 size-4" />
                斜体
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canWrite}
                onClick={() => insertMarkdownSnippet('\n## ', '\n', '二级标题')}
              >
                <Heading2Icon className="mr-1 size-4" />
                标题
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canWrite}
                onClick={() =>
                  insertMarkdownSnippet('[', '](https://example.com)', '链接文本')
                }
              >
                <LinkIcon className="mr-1 size-4" />
                链接
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canWrite}
                onClick={() =>
                  insertMarkdownSnippet('\n```ts\n', '\n```\n', 'const x = 1')
                }
              >
                <CodeIcon className="mr-1 size-4" />
                代码块
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canWrite}
                onClick={() => setMediaPickerTarget('inline')}
              >
                <ImageIcon className="mr-1 size-4" />
                插入图片
              </Button>
            </div>

            <div className="grid min-h-[520px] grid-cols-1 divide-y lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              <div className="flex flex-col p-3">
                <Controller
                  control={form.control}
                  name="content"
                  render={({ field }) => (
                    <Field className="flex flex-1 flex-col">
                      <FieldLabel
                        htmlFor="entry-content"
                        className="sr-only"
                      >
                        Markdown 正文
                      </FieldLabel>
                      <Textarea
                        id="entry-content"
                        ref={textareaRef}
                        disabled={!canWrite}
                        placeholder="使用 Markdown 编写内容..."
                        className="min-h-[480px] flex-1 resize-none border-0 p-0 font-mono text-sm shadow-none focus-visible:ring-0"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        name={field.name}
                      />
                    </Field>
                  )}
                />
              </div>

              <div className="max-h-[600px] overflow-y-auto bg-background p-4">
                <div className="mb-2 text-xs font-medium text-muted-foreground">
                  实时预览
                </div>
                <MarkdownRenderer content={watchedContent} />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">发布设置</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => {
                  const typeItems = [
                    { value: 'post', label: '文章 (Post)' },
                    { value: 'page', label: '页面 (Page)' },
                  ]
                  return (
                    <Field>
                      <FieldLabel htmlFor="entry-type">内容类型</FieldLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        items={typeItems}
                        disabled={!canWrite}
                      >
                        <SelectTrigger id="entry-type">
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
                    </Field>
                  )
                }}
              />

              <Controller
                control={form.control}
                name="status"
                render={({ field }) => {
                  const statusItems = [
                    { value: 'draft', label: '草稿 (Draft)' },
                    { value: 'published', label: '已发布 (Published)' },
                    { value: 'archived', label: '已归档 (Archived)' },
                  ]
                  return (
                    <Field>
                      <FieldLabel htmlFor="entry-status">发布状态</FieldLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        items={statusItems}
                        disabled={!canWrite || isPublishedEntryWithoutPublishPerm}
                      >
                        <SelectTrigger id="entry-status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="draft">草稿 (Draft)</SelectItem>
                          <SelectItem value="published" disabled={!canPublish}>
                            已发布 (Published)
                          </SelectItem>
                          <SelectItem value="archived" disabled={!canPublish}>
                            已归档 (Archived)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                  )
                }}
              />

              <Controller
                control={form.control}
                name="publishedAt"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="entry-published-at">
                      发布时间（支持定时发布）
                    </FieldLabel>
                    <Input
                      id="entry-published-at"
                      type="datetime-local"
                      disabled={
                        !canWrite ||
                        !canPublish ||
                        (watchedStatus !== 'published' && !field.value)
                      }
                      {...field}
                    />
                    {fieldState.error ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : null}
                  </Field>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">分类与标签</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => {
                  const categoryItems = [
                    { value: '__none__', label: '无分类' },
                    ...categories.map((cat) => ({
                      value: cat.id,
                      label: cat.name,
                    })),
                  ]
                  return (
                    <Field>
                      <FieldLabel htmlFor="entry-category">分类</FieldLabel>
                      <Select
                        value={field.value || '__none__'}
                        onValueChange={(value) =>
                          field.onChange(value === '__none__' ? '' : value)
                        }
                        items={categoryItems}
                        disabled={!canWrite}
                      >
                        <SelectTrigger id="entry-category">
                          <SelectValue placeholder="选择分类" />
                        </SelectTrigger>
                        <SelectContent>
                          {categoryItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  )
                }}
              />

              <Controller
                control={form.control}
                name="tagIds"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>标签</FieldLabel>
                    {tags.length === 0 ? (
                      <p className="text-xs text-muted-foreground">暂无标签</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {tags.map((tag) => {
                          const checked = field.value.includes(tag.id)
                          return (
                            <label
                              key={tag.id}
                              className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs"
                            >
                              <Checkbox
                                checked={checked}
                                disabled={!canWrite}
                                onCheckedChange={(nextChecked) => {
                                  if (nextChecked) {
                                    field.onChange([...field.value, tag.id])
                                  } else {
                                    field.onChange(
                                      field.value.filter((id) => id !== tag.id),
                                    )
                                  }
                                }}
                              />
                              <span>{tag.name}</span>
                            </label>
                          )
                        })}
                      </div>
                    )}
                  </Field>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">封面图片</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {coverPreview ? (
                <div className="overflow-hidden rounded-md border">
                  <img
                    src={coverPreview.url}
                    alt={coverPreview.alt ?? coverPreview.filename}
                    className="h-36 w-full object-cover"
                  />
                  <div className="truncate border-t px-2.5 py-1.5 text-xs text-muted-foreground">
                    {coverPreview.filename}
                  </div>
                </div>
              ) : (
                <div className="flex h-24 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                  未设置封面图片
                </div>
              )}

              {canWrite ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => setMediaPickerTarget('cover')}
                  >
                    <ImageIcon className="mr-1.5 size-4" />
                    选择封面
                  </Button>
                  {coverPreview ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        form.setValue('coverAssetId', null, {
                          shouldDirty: true,
                        })
                        setCoverPreview(null)
                      }}
                    >
                      <Trash2Icon className="size-4" />
                      <span className="sr-only">清除封面</span>
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">摘要与 SEO</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Controller
                control={form.control}
                name="excerpt"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="entry-excerpt">摘要</FieldLabel>
                    <Textarea
                      id="entry-excerpt"
                      rows={3}
                      placeholder="简短的内容摘要..."
                      disabled={!canWrite}
                      {...field}
                    />
                    {fieldState.error ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : null}
                  </Field>
                )}
              />

              <Controller
                control={form.control}
                name="metaTitle"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="entry-meta-title">SEO 标题</FieldLabel>
                    <Input
                      id="entry-meta-title"
                      placeholder="可选，默认使用内容标题"
                      disabled={!canWrite}
                      {...field}
                    />
                    {fieldState.error ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : null}
                  </Field>
                )}
              />

              <Controller
                control={form.control}
                name="metaDescription"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="entry-meta-description">
                      SEO 描述
                    </FieldLabel>
                    <Textarea
                      id="entry-meta-description"
                      rows={2}
                      placeholder="可选，默认使用摘要"
                      disabled={!canWrite}
                      {...field}
                    />
                    {fieldState.error ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : null}
                  </Field>
                )}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      <MediaPickerDialog
        open={mediaPickerTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setMediaPickerTarget(null)
          }
        }}
        defaultType="image"
        onSelect={handleMediaSelected}
      />
    </form>
  )
}
