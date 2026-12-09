import { useState } from 'react'
import { cn } from 'cn'

import { Button } from '#/components/ui/button'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { authClient } from '#/lib/auth-client'

interface LoginFormProps extends React.ComponentProps<'form'> {
  onSuccess?: () => void | Promise<void>
}

export function LoginForm({ className, onSuccess, ...props }: LoginFormProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setIsSubmitting(true)

    try {
      const result = await authClient.signIn.username({
        username,
        password,
      })

      if (result.error) {
        setErrorMessage('账号或密码错误')
        return
      }

      await onSuccess?.()
    } catch {
      setErrorMessage('登录失败，请稍后重试')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form
      className={cn('flex flex-col gap-6', className)}
      onSubmit={handleSubmit}
      {...props}
    >
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold">登录 Flash</h1>
          <p className="text-sm text-balance text-muted-foreground">
            请输入您的账号和密码以继续
          </p>
        </div>
        <Field>
          <FieldLabel htmlFor="username">账号</FieldLabel>
          <Input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            placeholder="请输入账号"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">密码</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="请输入密码"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>
        {errorMessage ? <FieldError>{errorMessage}</FieldError> : null}
        <Field>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? '登录中...' : '登录'}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  )
}
