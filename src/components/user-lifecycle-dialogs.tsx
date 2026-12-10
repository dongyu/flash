import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircleIcon, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'

import {
  PasswordToggleField,
  getErrorMessage,
} from '#/components/user-form-dialog'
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
import { FieldError, FieldGroup } from '#/components/ui/field'
import { deleteUserFn, resetUserPasswordFn } from '#/lib/user-management'
import type { UserListItem } from '#/lib/user-management'
import { resetUserPasswordFormSchema } from '#/lib/user-validation'
import type { ResetUserPasswordFormValues } from '#/lib/user-validation'

export interface ResetPasswordDialogProps {
  user: UserListItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => Promise<void> | void
}

export function ResetPasswordDialog({
  user,
  open,
  onOpenChange,
  onSuccess,
}: ResetPasswordDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ResetUserPasswordFormValues>({
    resolver: zodResolver(resetUserPasswordFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  })

  useEffect(() => {
    if (open) {
      setServerError(null)
      reset({
        password: '',
        confirmPassword: '',
      })
    }
  }, [open, reset])

  async function onSubmit(values: ResetUserPasswordFormValues) {
    if (!user || isSubmitting) {
      return
    }
    setServerError(null)

    try {
      await resetUserPasswordFn({
        data: {
          id: user.id,
          password: values.password,
        },
      })
      await onSuccess()
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error, '重置密码失败，请稍后重试'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>重置密码</DialogTitle>
          <DialogDescription>
            为用户 {user?.name ?? ''}（{user?.username ?? ''}
            ）设置新密码，保存后其现有会话将立即失效
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(onSubmit)}>
          <FieldGroup className="gap-4">
            <PasswordToggleField
              id="reset-password"
              label="新密码"
              placeholder="至少 8 位字符"
              autoComplete="new-password"
              registration={register('password')}
              error={errors.password}
            />

            <PasswordToggleField
              id="reset-confirm-password"
              label="确认新密码"
              placeholder="请再次输入新密码"
              autoComplete="new-password"
              registration={register('confirmPassword')}
              error={errors.confirmPassword}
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
                disabled={isSubmitting}
                aria-busy={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="animate-spin" aria-hidden="true" />
                    <span>重置中...</span>
                  </>
                ) : (
                  '确认重置'
                )}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export interface DeleteUserDialogProps {
  user: UserListItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => Promise<void> | void
}

export function DeleteUserDialog({
  user,
  open,
  onOpenChange,
  onSuccess,
}: DeleteUserDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    if (open) {
      setServerError(null)
      setIsDeleting(false)
    }
  }, [open, user])

  async function handleConfirmDelete() {
    if (!user || isDeleting) {
      return
    }
    setServerError(null)
    setIsDeleting(true)

    try {
      await deleteUserFn({ data: { id: user.id } })
      await onSuccess()
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error, '删除用户失败，请稍后重试'))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>确认删除用户</AlertDialogTitle>
          <AlertDialogDescription>
            确定要永久删除用户「{user?.name ?? ''}」（{user?.username ?? ''}
            ）吗？此操作不可撤销，将清除该用户的账号信息与全部活跃会话。
          </AlertDialogDescription>
        </AlertDialogHeader>

        {serverError ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>取消</AlertDialogCancel>
          <AlertDialogAction
            type="button"
            variant="destructive"
            disabled={isDeleting}
            aria-busy={isDeleting}
            onClick={() => void handleConfirmDelete()}
          >
            {isDeleting ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                <span>删除中...</span>
              </>
            ) : (
              '确认删除'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
