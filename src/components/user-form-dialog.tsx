import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Control, FieldPath, FieldValues } from 'react-hook-form'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { AvatarUpload } from '#/components/avatar-upload'
import { PasswordToggleField } from '#/components/password-toggle-field'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { getErrorMessage } from '#/lib/error-message'
import { createUserFn, updateUserFn } from '#/lib/user-management'
import type { AvailableRoleOption, UserListItem } from '#/lib/user-management'
import {
  createUserFormSchema,
  editUserFormSchema,
  normalizeOptionalString,
} from '#/lib/user-validation'
import type {
  CreateUserFormValues,
  EditUserFormValues,
} from '#/lib/user-validation'

function resolveDefaultRoleId(roles: Array<AvailableRoleOption>): string {
  return roles.find((role) => role.code === 'user')?.id ?? roles.at(0)?.id ?? ''
}

interface SharedProfileFieldsProps<TFieldValues extends FieldValues> {
  idPrefix: string
  control: Control<TFieldValues>
  fieldNames: {
    image: FieldPath<TFieldValues>
    name: FieldPath<TFieldValues>
    phone: FieldPath<TFieldValues>
    roleId: FieldPath<TFieldValues>
  }
  roles: Array<AvailableRoleOption>
  namePlaceholder: string
  previewName: string | null | undefined
  previewUsername: string | null | undefined
  disabled: boolean
  onUploadingChange: (uploading: boolean) => void
}

function SharedProfileFields<TFieldValues extends FieldValues>({
  idPrefix,
  control,
  fieldNames,
  roles,
  namePlaceholder,
  previewName,
  previewUsername,
  disabled,
  onUploadingChange,
}: SharedProfileFieldsProps<TFieldValues>) {
  const roleItems = roles.map((role) => ({
    value: role.id,
    label: role.name,
  }))

  return (
    <>
      <Controller
        control={control}
        name={fieldNames.image}
        render={({ field }) => (
          <Field>
            <FieldLabel>头像</FieldLabel>
            <AvatarUpload
              value={typeof field.value === 'string' ? field.value : null}
              onChange={(nextUrl) => field.onChange(nextUrl)}
              name={previewName}
              username={previewUsername}
              disabled={disabled}
              onUploadingChange={onUploadingChange}
            />
          </Field>
        )}
      />

      <Controller
        control={control}
        name={fieldNames.name}
        render={({ field, fieldState }) => (
          <Field data-invalid={!!fieldState.error}>
            <FieldLabel htmlFor={`${idPrefix}-name`}>昵称</FieldLabel>
            <Input
              id={`${idPrefix}-name`}
              type="text"
              placeholder={namePlaceholder}
              aria-invalid={!!fieldState.error}
              aria-describedby={
                fieldState.error ? `${idPrefix}-name-error` : undefined
              }
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              value={typeof field.value === 'string' ? field.value : ''}
              onChange={field.onChange}
            />
            <FieldError
              id={`${idPrefix}-name-error`}
              errors={[fieldState.error]}
            />
          </Field>
        )}
      />

      <Controller
        control={control}
        name={fieldNames.phone}
        render={({ field, fieldState }) => (
          <Field data-invalid={!!fieldState.error}>
            <FieldLabel htmlFor={`${idPrefix}-phone`}>手机号</FieldLabel>
            <Input
              id={`${idPrefix}-phone`}
              type="tel"
              placeholder="选填，11 位中国大陆手机号"
              aria-invalid={!!fieldState.error}
              aria-describedby={
                fieldState.error ? `${idPrefix}-phone-error` : undefined
              }
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              value={typeof field.value === 'string' ? field.value : ''}
              onChange={field.onChange}
            />
            <FieldError
              id={`${idPrefix}-phone-error`}
              errors={[fieldState.error]}
            />
          </Field>
        )}
      />

      <Controller
        control={control}
        name={fieldNames.roleId}
        render={({ field, fieldState }) => (
          <Field data-invalid={!!fieldState.error}>
            <FieldLabel htmlFor={`${idPrefix}-role`}>角色</FieldLabel>
            <Select
              value={typeof field.value === 'string' ? field.value : ''}
              onValueChange={(nextValue) => field.onChange(nextValue ?? '')}
              items={roleItems}
              disabled={disabled}
            >
              <SelectTrigger
                id={`${idPrefix}-role`}
                aria-label="角色"
                aria-invalid={!!fieldState.error}
                className="w-full"
              >
                <SelectValue placeholder="请选择角色" />
              </SelectTrigger>
              <SelectContent>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.id}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError
              id={`${idPrefix}-role-error`}
              errors={[fieldState.error]}
            />
          </Field>
        )}
      />
    </>
  )
}

export interface CreateUserDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  roles: Array<AvailableRoleOption>
  onSuccess: () => Promise<void> | void
}

export function CreateUserDialog({
  open,
  onOpenChange,
  roles,
  onSuccess,
}: CreateUserDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const defaultRoleId = resolveDefaultRoleId(roles)

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      username: '',
      password: '',
      confirmPassword: '',
      name: '',
      phone: '',
      roleId: defaultRoleId,
      image: null,
    },
  })

  useEffect(() => {
    if (open) {
      setServerError(null)
      setIsUploadingAvatar(false)
      reset({
        username: '',
        password: '',
        confirmPassword: '',
        name: '',
        phone: '',
        roleId: defaultRoleId,
        image: null,
      })
    }
  }, [open, defaultRoleId, reset])

  const watchedName = useWatch({ control, name: 'name' })
  const watchedUsername = useWatch({ control, name: 'username' })

  async function onSubmit(values: CreateUserFormValues) {
    if (isSubmitting || isUploadingAvatar) {
      return
    }
    setServerError(null)

    try {
      await createUserFn({
        data: {
          username: values.username.trim(),
          password: values.password,
          name: normalizeOptionalString(values.name),
          phone: normalizeOptionalString(values.phone),
          roleId: values.roleId,
          image: normalizeOptionalString(values.image),
        },
      })
      await onSuccess()
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error, '创建用户失败，请稍后重试'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>新建用户</DialogTitle>
          <DialogDescription>
            填写账号、密码与角色信息以创建新用户，未填写昵称时将默认使用账号
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(onSubmit)}>
          <FieldGroup className="gap-4">
            <Controller
              control={control}
              name="username"
              render={({ field, fieldState }) => (
                <Field data-invalid={!!fieldState.error}>
                  <FieldLabel htmlFor="create-username">账号</FieldLabel>
                  <Input
                    id="create-username"
                    type="text"
                    autoComplete="off"
                    placeholder="3-30 位字母、数字、下划线或点号"
                    aria-invalid={!!fieldState.error}
                    aria-describedby={
                      fieldState.error ? 'create-username-error' : undefined
                    }
                    {...field}
                  />
                  <FieldError
                    id="create-username-error"
                    errors={[fieldState.error]}
                  />
                </Field>
              )}
            />

            <PasswordToggleField
              id="create-password"
              label="密码"
              placeholder="至少 8 位字符"
              autoComplete="new-password"
              control={control}
              name="password"
            />

            <PasswordToggleField
              id="create-confirm-password"
              label="确认密码"
              placeholder="请再次输入密码"
              autoComplete="new-password"
              control={control}
              name="confirmPassword"
            />

            <SharedProfileFields
              idPrefix="create"
              control={control}
              fieldNames={{
                image: 'image',
                name: 'name',
                phone: 'phone',
                roleId: 'roleId',
              }}
              roles={roles}
              namePlaceholder="选填，留空时默认使用账号"
              previewName={watchedName}
              previewUsername={watchedUsername}
              disabled={isSubmitting}
              onUploadingChange={setIsUploadingAvatar}
            />

            {serverError ? <FieldError>{serverError}</FieldError> : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || isUploadingAvatar}
                aria-busy={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="animate-spin" aria-hidden="true" />
                    <span>创建中...</span>
                  </>
                ) : (
                  '创建用户'
                )}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export interface EditUserDialogProps {
  user: UserListItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  roles: Array<AvailableRoleOption>
  onSuccess: () => Promise<void> | void
}

export function EditUserDialog({
  user,
  open,
  onOpenChange,
  roles,
  onSuccess,
}: EditUserDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const defaultRoleId = resolveDefaultRoleId(roles)

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      name: '',
      phone: '',
      roleId: defaultRoleId,
      image: null,
    },
  })

  useEffect(() => {
    if (open && user) {
      setServerError(null)
      setIsUploadingAvatar(false)
      reset({
        name: user.name,
        phone: user.phone ?? '',
        roleId: user.role?.id ?? defaultRoleId,
        image: user.image ?? null,
      })
    }
  }, [open, user, defaultRoleId, reset])

  const watchedName = useWatch({ control, name: 'name' })

  async function onSubmit(values: EditUserFormValues) {
    if (!user || isSubmitting || isUploadingAvatar) {
      return
    }
    setServerError(null)

    try {
      await updateUserFn({
        data: {
          id: user.id,
          name: values.name.trim(),
          phone: normalizeOptionalString(values.phone),
          roleId: values.roleId,
          image: normalizeOptionalString(values.image),
        },
      })
      await onSuccess()
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error, '保存修改失败，请稍后重试'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>编辑用户</DialogTitle>
          <DialogDescription>
            修改用户昵称、手机号、头像与所属角色，账号创建后不可更改
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(onSubmit)}>
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="edit-username">账号</FieldLabel>
              <Input
                id="edit-username"
                type="text"
                value={user?.username ?? ''}
                disabled
                readOnly
              />
            </Field>

            <SharedProfileFields
              idPrefix="edit"
              control={control}
              fieldNames={{
                image: 'image',
                name: 'name',
                phone: 'phone',
                roleId: 'roleId',
              }}
              roles={roles}
              namePlaceholder="请输入昵称"
              previewName={watchedName}
              previewUsername={user?.username}
              disabled={isSubmitting}
              onUploadingChange={setIsUploadingAvatar}
            />

            {serverError ? <FieldError>{serverError}</FieldError> : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || isUploadingAvatar}
                aria-busy={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="animate-spin" aria-hidden="true" />
                    <span>保存中...</span>
                  </>
                ) : (
                  '保存修改'
                )}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
