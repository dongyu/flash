import { zodResolver } from '@hookform/resolvers/zod'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { PasswordToggleField } from '#/components/password-toggle-field'

const passwordSchema = z.object({
  password: z.string().min(8, '密码长度至少为 8 个字符'),
})

function ControlledPasswordHarness({
  disabled = false,
}: {
  disabled?: boolean
}) {
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '' },
  })

  return (
    <form noValidate onSubmit={handleSubmit(() => {})}>
      <PasswordToggleField
        id="test-password"
        label={disabled ? '原密码' : '新密码'}
        placeholder={disabled ? '请输入原密码' : '请输入新密码'}
        autoComplete={disabled ? 'current-password' : 'new-password'}
        control={control}
        name="password"
        disabled={disabled}
      />
      <button type="submit">提交</button>
    </form>
  )
}

describe('PasswordToggleField', () => {
  it('toggles password visibility with accessible button labels and renders validation error', async () => {
    const user = userEvent.setup()

    render(<ControlledPasswordHarness />)

    const input = screen.getByLabelText('新密码')
    expect(input).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: '提交' }))

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'test-password-error')
    expect(
      await screen.findByText('密码长度至少为 8 个字符'),
    ).toBeInTheDocument()

    const showButton = screen.getByRole('button', { name: '显示新密码' })
    expect(showButton).toHaveAttribute('aria-pressed', 'false')
    expect(showButton).toHaveAttribute('aria-controls', 'test-password')

    await user.click(showButton)
    expect(input).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: '隐藏新密码' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('disables both input and toggle button when disabled is true', () => {
    render(<ControlledPasswordHarness disabled />)

    expect(screen.getByLabelText('原密码')).toBeDisabled()
    expect(screen.getByRole('button', { name: '显示原密码' })).toBeDisabled()
  })
})
