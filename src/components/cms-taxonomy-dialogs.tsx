import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircleIcon, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'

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
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import {
  createCategoryFn,
  createTagFn,
  deleteCategoryFn,
  deleteTagFn,
  updateCategoryFn,
  updateTagFn,
} from '#/lib/cms-taxonomy'
import type { CmsCategoryRecord, CmsTagRecord } from '#/lib/cms-taxonomy'
import {
  categoryFormSchema,
  normalizeOptionalTaxonomyText,
  tagFormSchema,
} from '#/lib/cms-taxonomy-validation'
import type {
  CategoryFormValues,
  TagFormValues,
} from '#/lib/cms-taxonomy-validation'
import { getErrorMessage } from '#/lib/error-message'

export interface CategoryFormDialogProps {
  category: CmsCategoryRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => Promise<void> | void
}

export function CategoryFormDialog({
  category,
  open,
  onOpenChange,
  onSuccess,
}: CategoryFormDialogProps) {
  const isEditing = category !== null
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      name: '',
      slug: '',
      description: '',
    },
  })

  useEffect(() => {
    if (open) {
      setServerError(null)
      reset({
        name: category?.name ?? '',
        slug: category?.slug ?? '',
        description: category?.description ?? '',
      })
    }
  }, [category, open, reset])

  async function onSubmit(values: CategoryFormValues) {
    if (isSubmitting) {
      return
    }
    setServerError(null)

    const payload = {
      name: values.name.trim(),
      slug: normalizeOptionalTaxonomyText(values.slug),
      description: normalizeOptionalTaxonomyText(values.description),
    }

    try {
      if (category) {
        await updateCategoryFn({
          data: {
            id: category.id,
            ...payload,
          },
        })
      } else {
        await createCategoryFn({
          data: payload,
        })
      }
      await onSuccess()
      onOpenChange(false)
    } catch (error) {
      setServerError(
        getErrorMessage(
          error,
          isEditing ? '更新分类失败，请稍后重试' : '创建分类失败，请稍后重试',
        ),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? '编辑分类' : '新建分类'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? '修改分类名称、Slug 或描述信息。'
              : '创建内容分类；留空 Slug 时将根据名称自动生成。'}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          {serverError ? (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Controller
              control={control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="category-name">名称</FieldLabel>
                  <Input
                    {...field}
                    id="category-name"
                    placeholder="例如：技术专栏"
                    aria-invalid={fieldState.invalid}
                    disabled={isSubmitting}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={control}
              name="slug"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="category-slug">Slug</FieldLabel>
                  <Input
                    {...field}
                    id="category-slug"
                    placeholder="留空则自动生成，例如 tech-notes"
                    aria-invalid={fieldState.invalid}
                    disabled={isSubmitting}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={control}
              name="description"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="category-description">描述</FieldLabel>
                  <Textarea
                    {...field}
                    id="category-description"
                    rows={3}
                    placeholder="可选，简要说明该分类涵盖的内容"
                    aria-invalid={fieldState.invalid}
                    disabled={isSubmitting}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              取消
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              {isEditing ? '保存修改' : '创建分类'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export interface TagFormDialogProps {
  tag: CmsTagRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => Promise<void> | void
}

export function TagFormDialog({
  tag,
  open,
  onOpenChange,
  onSuccess,
}: TagFormDialogProps) {
  const isEditing = tag !== null
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<TagFormValues>({
    resolver: zodResolver(tagFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      name: '',
      slug: '',
    },
  })

  useEffect(() => {
    if (open) {
      setServerError(null)
      reset({
        name: tag?.name ?? '',
        slug: tag?.slug ?? '',
      })
    }
  }, [open, reset, tag])

  async function onSubmit(values: TagFormValues) {
    if (isSubmitting) {
      return
    }
    setServerError(null)

    const payload = {
      name: values.name.trim(),
      slug: normalizeOptionalTaxonomyText(values.slug),
    }

    try {
      if (tag) {
        await updateTagFn({
          data: {
            id: tag.id,
            ...payload,
          },
        })
      } else {
        await createTagFn({
          data: payload,
        })
      }
      await onSuccess()
      onOpenChange(false)
    } catch (error) {
      setServerError(
        getErrorMessage(
          error,
          isEditing ? '更新标签失败，请稍后重试' : '创建标签失败，请稍后重试',
        ),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? '编辑标签' : '新建标签'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? '修改标签名称或 Slug。'
              : '创建内容标签；留空 Slug 时将根据名称自动生成。'}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          {serverError ? (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Controller
              control={control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="tag-name">名称</FieldLabel>
                  <Input
                    {...field}
                    id="tag-name"
                    placeholder="例如：TypeScript"
                    aria-invalid={fieldState.invalid}
                    disabled={isSubmitting}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={control}
              name="slug"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="tag-slug">Slug</FieldLabel>
                  <Input
                    {...field}
                    id="tag-slug"
                    placeholder="留空则自动生成，例如 typescript"
                    aria-invalid={fieldState.invalid}
                    disabled={isSubmitting}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              取消
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              {isEditing ? '保存修改' : '创建标签'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export interface DeleteTaxonomyDialogProps {
  target:
    | { kind: 'category'; item: CmsCategoryRecord }
    | { kind: 'tag'; item: CmsTagRecord }
    | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => Promise<void> | void
}

export function DeleteTaxonomyDialog({
  target,
  open,
  onOpenChange,
  onSuccess,
}: DeleteTaxonomyDialogProps) {
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setServerError(null)
    }
  }, [open])

  async function handleConfirm() {
    if (!target || submitting) {
      return
    }
    setSubmitting(true)
    setServerError(null)

    try {
      if (target.kind === 'category') {
        await deleteCategoryFn({ data: { id: target.item.id } })
      } else {
        await deleteTagFn({ data: { id: target.item.id } })
      }
      await onSuccess()
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error, '删除失败，请稍后重试'))
    } finally {
      setSubmitting(false)
    }
  }

  const label = target?.kind === 'category' ? '分类' : '标签'
  const description =
    target?.kind === 'category'
      ? `确定要删除分类「${target.item.name}」吗？已关联该分类的文章将变为未分类状态。`
      : `确定要删除标签「${target?.item.name ?? ''}」吗？该标签与文章的关联关系也将一并移除。`

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除{label}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        {serverError ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={submitting}
            onClick={(event) => {
              event.preventDefault()
              void handleConfirm()
            }}
          >
            {submitting ? <Loader2 className="animate-spin" /> : null}
            确认删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
