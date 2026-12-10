import { zodResolver } from '@hookform/resolvers/zod'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { useForm } from 'react-hook-form'

import { AvatarUpload } from '#/components/avatar-upload'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#/components/ui/input-group'
import { changeMyPasswordFn, updateMyProfileFn } from '#/lib/account-settings'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'
import {
  accountProfileFormSchema,
  changePasswordFormSchema,
  normalizeOptionalString,
} from '#/lib/user-validation'
import type {
  AccountProfileFormValues,
  ChangePasswordFormValues,
} from '#/lib/user-validation'

export const Route = createFileRoute('/_authenticated/settings/account')({
  staticData: {
    breadcrumb: [{ label: '设置' }, { label: '账户' }],
  },
  component: AccountSettingsPage,
})

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message
  }
  return fallback
}

interface PasswordToggleFieldProps {
  id: string
  label: string
  placeholder: string
  autoComplete: string
  registration: UseFormRegisterReturn
  error?: { message?: string }
  disabled?: boolean
}

function PasswordToggleField({
  id,
  label,
  placeholder,
  autoComplete,
  registration,
  error,
  disabled,
}: PasswordToggleFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupInput
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          {...registration}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            type="button"
            size="icon-xs"
            disabled={disabled}
            aria-label={visible ? `隐藏${label}` : `显示${label}`}
            aria-pressed={visible}
            aria-controls={id}
            onClick={() => setVisible((prev) => !prev)}
          >
            {visible ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <FieldError id={`${id}-error`} errors={[error]} />
    </Field>
  )
}

function AccountSettingsPage() {
  const { user } = Route.useRouteContext()
  const router = useRouter()
  const canManageAccount = hasPermission(user, PERMISSIONS.ACCOUNT_MANAGE)

  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null)

  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null)

  const profileForm = useForm<AccountProfileFormValues>({
    resolver: zodResolver(accountProfileFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      name: user.name,
      phone: user.phone ?? '',
      image: user.image ?? null,
    },
  })

  useEffect(() => {
    profileForm.reset({
      name: user.name,
      phone: user.phone ?? '',
      image: user.image ?? null,
    })
  }, [user.name, user.phone, user.image, profileForm])

  const passwordForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  const watchedName = profileForm.watch('name')
  const watchedImage = profileForm.watch('image')
  const { errors: profileErrors, isSubmitting: isProfileSubmitting } =
    profileForm.formState
  const { errors: passwordErrors, isSubmitting: isPasswordSubmitting } =
    passwordForm.formState

  async function onSubmitProfile(values: AccountProfileFormValues) {
    if (!canManageAccount || isUploadingAvatar) {
      return
    }
    setProfileError(null)
    setProfileSuccess(null)

    try {
      await updateMyProfileFn({
        data: {
          name: values.name.trim(),
          phone: normalizeOptionalString(values.phone),
          image: normalizeOptionalString(values.image),
        },
      })
      await router.invalidate()
      setProfileSuccess('个人资料已更新')
    } catch (error) {
      setProfileError(getErrorMessage(error, '保存个人资料失败，请稍后重试'))
    }
  }

  async function onSubmitPassword(values: ChangePasswordFormValues) {
    if (!canManageAccount) {
      return
    }
    setPasswordError(null)
    setPasswordSuccess(null)

    try {
      await changeMyPasswordFn({
        data: {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
          confirmPassword: values.confirmPassword,
        },
      })
      passwordForm.reset({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      })
      setPasswordSuccess('密码已修改，下次登录请使用新密码')
    } catch (error) {
      setPasswordError(getErrorMessage(error, '修改密码失败，请稍后重试'))
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">账户设置</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理您的个人资料、头像与登录密码
        </p>
      </div>

      {!canManageAccount ? (
        <p role="alert" className="text-sm text-destructive">
          当前账户暂无个人账户管理权限
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>个人资料</CardTitle>
          <CardDescription>
            账号与角色由管理员维护，您可更新头像、昵称和手机号
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={profileForm.handleSubmit(onSubmitProfile)}>
            <FieldGroup className="gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="account-username">账号</FieldLabel>
                  <Input
                    id="account-username"
                    type="text"
                    value={user.username ?? ''}
                    disabled
                    readOnly
                  />
                </Field>

                <Field>
                  <FieldLabel>当前角色</FieldLabel>
                  <div className="flex h-9 items-center">
                    <Badge
                      variant={
                        user.role?.code === 'admin' ? 'default' : 'secondary'
                      }
                    >
                      {user.role?.name ?? '未分配角色'}
                    </Badge>
                  </div>
                </Field>
              </div>

              <Field>
                <FieldLabel>头像</FieldLabel>
                <AvatarUpload
                  value={watchedImage ?? null}
                  onChange={(nextUrl) => {
                    setProfileSuccess(null)
                    profileForm.setValue('image', nextUrl, {
                      shouldDirty: true,
                    })
                  }}
                  name={watchedName}
                  username={user.username}
                  disabled={!canManageAccount || isProfileSubmitting}
                  onUploadingChange={setIsUploadingAvatar}
                />
              </Field>

              <Field data-invalid={!!profileErrors.name}>
                <FieldLabel htmlFor="account-name">昵称</FieldLabel>
                <Input
                  id="account-name"
                  type="text"
                  placeholder="请输入昵称"
                  disabled={!canManageAccount || isProfileSubmitting}
                  aria-invalid={!!profileErrors.name}
                  aria-describedby={
                    profileErrors.name ? 'account-name-error' : undefined
                  }
                  {...profileForm.register('name', {
                    onChange: () => setProfileSuccess(null),
                  })}
                />
                <FieldError
                  id="account-name-error"
                  errors={[profileErrors.name]}
                />
              </Field>

              <Field data-invalid={!!profileErrors.phone}>
                <FieldLabel htmlFor="account-phone">手机号</FieldLabel>
                <Input
                  id="account-phone"
                  type="tel"
                  placeholder="选填，11 位中国大陆手机号"
                  disabled={!canManageAccount || isProfileSubmitting}
                  aria-invalid={!!profileErrors.phone}
                  aria-describedby={
                    profileErrors.phone ? 'account-phone-error' : undefined
                  }
                  {...profileForm.register('phone', {
                    onChange: () => setProfileSuccess(null),
                  })}
                />
                <FieldError
                  id="account-phone-error"
                  errors={[profileErrors.phone]}
                />
              </Field>

              {profileError ? <FieldError>{profileError}</FieldError> : null}
              {profileSuccess ? (
                <p role="status" className="text-sm text-emerald-600">
                  {profileSuccess}
                </p>
              ) : null}

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={
                    !canManageAccount ||
                    isProfileSubmitting ||
                    isUploadingAvatar
                  }
                  aria-busy={isProfileSubmitting}
                >
                  {isProfileSubmitting ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden="true" />
                      <span>保存中...</span>
                    </>
                  ) : (
                    '保存资料'
                  )}
                </Button>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>安全设置</CardTitle>
          <CardDescription>
            修改登录密码需先验证原密码，新密码长度不少于 8 位
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            noValidate
            onSubmit={passwordForm.handleSubmit(onSubmitPassword)}
          >
            <FieldGroup className="gap-4">
              <PasswordToggleField
                id="account-current-password"
                label="原密码"
                placeholder="请输入原密码"
                autoComplete="current-password"
                disabled={!canManageAccount || isPasswordSubmitting}
                registration={passwordForm.register('currentPassword', {
                  onChange: () => setPasswordSuccess(null),
                })}
                error={passwordErrors.currentPassword}
              />

              <PasswordToggleField
                id="account-new-password"
                label="新密码"
                placeholder="至少 8 位字符"
                autoComplete="new-password"
                disabled={!canManageAccount || isPasswordSubmitting}
                registration={passwordForm.register('newPassword', {
                  onChange: () => setPasswordSuccess(null),
                })}
                error={passwordErrors.newPassword}
              />

              <PasswordToggleField
                id="account-confirm-password"
                label="确认新密码"
                placeholder="请再次输入新密码"
                autoComplete="new-password"
                disabled={!canManageAccount || isPasswordSubmitting}
                registration={passwordForm.register('confirmPassword', {
                  onChange: () => setPasswordSuccess(null),
                })}
                error={passwordErrors.confirmPassword}
              />

              {passwordError ? <FieldError>{passwordError}</FieldError> : null}
              {passwordSuccess ? (
                <p role="status" className="text-sm text-emerald-600">
                  {passwordSuccess}
                </p>
              ) : null}

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={!canManageAccount || isPasswordSubmitting}
                  aria-busy={isPasswordSubmitting}
                >
                  {isPasswordSubmitting ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden="true" />
                      <span>提交中...</span>
                    </>
                  ) : (
                    '修改密码'
                  )}
                </Button>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
