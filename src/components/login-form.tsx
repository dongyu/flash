import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { cn } from 'cn'
import { z } from 'zod'

import { Button } from '#/components/ui/button'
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
import { authClient } from '#/lib/auth-client'
import { usernameSchema } from '#/lib/user-validation'

const CREDENTIAL_ERROR_CODES = new Set([
  'INVALID_USERNAME_OR_PASSWORD',
  'INVALID_EMAIL_OR_PASSWORD',
  'INVALID_USERNAME',
  'INVALID_PASSWORD',
  'USER_NOT_FOUND',
])

const CREDENTIAL_ERROR_MESSAGE_PATTERN =
  /invalid.*(username|password)|user not found/i

const DISABLED_ERROR_MESSAGE_PATTERN = /账号已被禁用|user[_ ]disabled/i

interface SignInErrorShape {
  code?: string
  message?: string
  status?: number
}

function resolveSignInErrorMessage(error: SignInErrorShape): string {
  if (
    error.code === 'USER_DISABLED' ||
    (error.status === 403 &&
      (!error.code || error.code === 'USER_DISABLED') &&
      (!error.message || DISABLED_ERROR_MESSAGE_PATTERN.test(error.message))) ||
    (!error.status &&
      !error.code &&
      DISABLED_ERROR_MESSAGE_PATTERN.test(error.message ?? ''))
  ) {
    return '账号已被禁用，无法登录'
  }

  if (
    error.status === 401 ||
    (error.code && CREDENTIAL_ERROR_CODES.has(error.code)) ||
    (!error.status &&
      !error.code &&
      CREDENTIAL_ERROR_MESSAGE_PATTERN.test(error.message ?? ''))
  ) {
    return '账号或密码错误'
  }

  return '登录失败，请稍后重试'
}

const loginSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1, '请输入密码'),
})

type LoginFormValues = z.infer<typeof loginSchema>

interface LoginFormProps extends React.ComponentProps<'form'> {
  onSuccess?: () => void | Promise<void>
}

export function LoginForm({ className, onSuccess, ...props }: LoginFormProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'all',
    defaultValues: {
      username: '',
      password: '',
    },
  })

  async function onSubmit(values: LoginFormValues) {
    if (isSubmitting) {
      return
    }

    setErrorMessage(null)

    try {
      const result = await authClient.signIn.username({
        username: values.username,
        password: values.password,
      })

      if (result.error) {
        setErrorMessage(resolveSignInErrorMessage(result.error))
        return
      }

      await onSuccess?.()
    } catch {
      setErrorMessage('登录失败，请稍后重试')
    }
  }

  return (
    <form
      noValidate
      className={cn('flex flex-col gap-6', className)}
      onSubmit={handleSubmit(onSubmit)}
      {...props}
    >
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold">登录 Flash</h1>
          <p className="text-sm text-balance text-muted-foreground">
            请输入您的账号和密码以继续
          </p>
        </div>
        <Field data-invalid={!!errors.username}>
          <FieldLabel htmlFor="username">账号</FieldLabel>
          <Input
            id="username"
            type="text"
            autoComplete="username"
            placeholder="请输入账号"
            aria-invalid={!!errors.username}
            aria-describedby={errors.username ? 'username-error' : undefined}
            {...register('username')}
          />
          <FieldError id="username-error" errors={[errors.username]} />
        </Field>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">密码</FieldLabel>
          <InputGroup>
            <InputGroupInput
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="请输入密码"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'password-error' : undefined}
              {...register('password')}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                type="button"
                size="icon-xs"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                aria-pressed={showPassword}
                aria-controls="password"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <FieldError id="password-error" errors={[errors.password]} />
        </Field>
        {errorMessage ? <FieldError>{errorMessage}</FieldError> : null}
        <Field>
          <Button
            type="submit"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>登录中...</span>
              </>
            ) : (
              '登录'
            )}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  )
}
