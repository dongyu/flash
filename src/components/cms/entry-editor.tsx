import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useRouter } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  Loader2Icon,
  PlusIcon,
  SaveIcon,
} from 'lucide-react'

import {
  CategoryFormDialog,
  TagFormDialog,
} from '#/components/cms-taxonomy-dialogs'
import { MediaPickerDialog } from '#/components/cms/media-picker-dialog'
import { RichTextEditor } from '#/components/cms/rich-text-editor'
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
import { createCmsEntryFn, updateCmsEntryFn } from '#/lib/cms-entry'
import type { CmsEntryRecord } from '#/lib/cms-entry'
import { cmsEntryFormSchema } from '#/lib/cms-entry-validation'
import type { CmsEntryFormValues } from '#/lib/cms-entry-validation'
import type { MediaAssetItem } from '#/lib/cms-media'
import { listCategoriesFn, listTagsFn } from '#/lib/cms-taxonomy'
import type { CmsCategoryRecord, CmsTagRecord } from '#/lib/cms-taxonomy'
import { getErrorMessage } from '#/lib/error-message'

export interface EntryEditorProps {
  mode: 'create' | 'edit'
  entry?: CmsEntryRecord
  categories: Array<CmsCategoryRecord>
  tags: Array<CmsTagRecord>
  canWrite: boolean
  canPublish: boolean
  canUploadMedia?: boolean
}

export function EntryEditor({
  mode,
  entry,
  categories: initialCategories,
  tags: initialTags,
  canWrite,
  canPublish,
  canUploadMedia = true,
}: EntryEditorProps) {
  const router = useRouter()
  const [categories, setCategories] =
    useState<Array<CmsCategoryRecord>>(initialCategories)
  const [tags, setTags] = useState<Array<CmsTagRecord>>(initialTags)
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false)
  const [tagDialogOpen, setTagDialogOpen] = useState(false)
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false)
  const [pendingInsertImage, setPendingInsertImage] = useState<{
    url: string
    alt?: string | null
  } | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null)

  const form = useForm<CmsEntryFormValues>({
    resolver: zodResolver(cmsEntryFormSchema),
    defaultValues: {
      title: entry?.title ?? '',
      content: entry?.content ?? '',
      status: entry?.status ?? 'draft',
      categoryId: entry?.categoryId ?? '',
      tagIds: entry?.tags.map((tag) => tag.id) ?? [],
    },
  })

  const isPublishedEntryWithoutPublishPerm =
    !canPublish && entry?.status === 'published'

  function handleMediaSelected(asset: MediaAssetItem) {
    setPendingInsertImage({
      url: asset.url,
      alt: asset.alt?.trim() || asset.filename,
    })
  }

  async function handleCategoryCreated() {
    const previousIds = new Set(categories.map((cat) => cat.id))
    const nextCategories = await listCategoriesFn()
    setCategories(nextCategories)
    const created = nextCategories.find((cat) => !previousIds.has(cat.id))
    if (created) {
      form.setValue('categoryId', created.id, { shouldDirty: true })
    }
  }

  async function handleTagCreated() {
    const previousIds = new Set(tags.map((tag) => tag.id))
    const nextTags = await listTagsFn()
    setTags(nextTags)
    const created = nextTags.find((tag) => !previousIds.has(tag.id))
    if (created) {
      const current = form.getValues('tagIds')
      if (!current.includes(created.id)) {
        form.setValue('tagIds', [...current, created.id], { shouldDirty: true })
      }
    }
  }

  async function onSubmit(values: CmsEntryFormValues) {
    if (!canWrite) {
      return
    }
    setSubmitError(null)
    setSubmitSuccess(null)

    const payload = {
      title: values.title.trim(),
      content: values.content,
      status: values.status,
      categoryId: values.categoryId.trim() || null,
      tagIds: values.tagIds,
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
          title: updated.title,
          content: updated.content,
          status: updated.status,
          categoryId: updated.categoryId ?? '',
          tagIds: updated.tags.map((tag) => tag.id),
        })
        setSubmitSuccess('内容已保存')
        await router.invalidate()
      }
    } catch (error) {
      setSubmitError(getErrorMessage(error, '保存失败，请稍后重试'))
    }
  }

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
            当前角色无发布权限（cms:publish），仅可保存草稿或编辑正文，无法发布或归档内容。
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Controller
            control={form.control}
            name="title"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="entry-title">标题</FieldLabel>
                <Input
                  id="entry-title"
                  placeholder="输入内容标题..."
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
            name="content"
            render={({ field }) => (
              <Field>
                <FieldLabel className="sr-only">正文内容</FieldLabel>
                <RichTextEditor
                  value={field.value}
                  onChange={field.onChange}
                  onRequestMediaPicker={() => setMediaPickerOpen(true)}
                  pendingInsertImage={pendingInsertImage}
                  onPendingImageConsumed={() => setPendingInsertImage(null)}
                  disabled={!canWrite}
                  canUploadMedia={canUploadMedia}
                />
              </Field>
            )}
          />
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">发布设置</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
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
                      <div className="flex items-center justify-between">
                        <FieldLabel htmlFor="entry-category">分类</FieldLabel>
                        {canWrite ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-1.5 text-xs"
                            onClick={() => setCategoryDialogOpen(true)}
                          >
                            <PlusIcon className="mr-0.5 size-3" />
                            新建分类
                          </Button>
                        ) : null}
                      </div>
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
                    <div className="flex items-center justify-between">
                      <FieldLabel>标签</FieldLabel>
                      {canWrite ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5 text-xs"
                          onClick={() => setTagDialogOpen(true)}
                        >
                          <PlusIcon className="mr-0.5 size-3" />
                          新建标签
                        </Button>
                      ) : null}
                    </div>
                    {tags.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        暂无标签，可点击右上角快速新建
                      </p>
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
        </div>
      </div>

      <MediaPickerDialog
        open={mediaPickerOpen}
        onOpenChange={setMediaPickerOpen}
        onSelect={handleMediaSelected}
      />

      <CategoryFormDialog
        open={categoryDialogOpen}
        onOpenChange={setCategoryDialogOpen}
        category={null}
        onSuccess={handleCategoryCreated}
      />

      <TagFormDialog
        open={tagDialogOpen}
        onOpenChange={setTagDialogOpen}
        tag={null}
        onSuccess={handleTagCreated}
      />
    </form>
  )
}
