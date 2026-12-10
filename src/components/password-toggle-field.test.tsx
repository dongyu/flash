import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { PasswordToggleField } from '#/components/password-toggle-field'

function makeRegistration() {
  return {
    name: 'password',
    onChange: vi.fn().mockResolvedValue(undefined),
    onBlur: vi.fn().mockResolvedValue(undefined),
    ref: vi.fn(),
  }
}

describe('PasswordToggleField', () => {
  it('toggles password visibility with accessible button labels and renders validation error', async () => {
    const user = userEvent.setup()

    render(
      <PasswordToggleField
        id="test-password"
        label="新密码"
        placeholder="请输入新密码"
        autoComplete="new-password"
        registration={makeRegistration()}
        error={{ message: '密码长度至少为 8 个字符' }}
      />,
    )

    const input = screen.getByLabelText('新密码')
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'test-password-error')
    expect(screen.getByText('密码长度至少为 8 个字符')).toBeInTheDocument()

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
    render(
      <PasswordToggleField
        id="disabled-password"
        label="原密码"
        placeholder="请输入原密码"
        autoComplete="current-password"
        registration={makeRegistration()}
        disabled
      />,
    )

    expect(screen.getByLabelText('原密码')).toBeDisabled()
    expect(screen.getByRole('button', { name: '显示原密码' })).toBeDisabled()
  })
})
