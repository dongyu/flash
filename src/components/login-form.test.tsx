import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LoginForm } from '#/components/login-form'

const { signInUsernameMock } = vi.hoisted(() => ({
  signInUsernameMock: vi.fn(),
}))

vi.mock('#/lib/auth-client', () => ({
  authClient: {
    signIn: {
      username: signInUsernameMock,
    },
  },
}))

beforeEach(() => {
  signInUsernameMock.mockReset()
})

describe('LoginForm', () => {
  it('renders Chinese username and password fields without OAuth, forgot password, or sign up links', () => {
    render(<LoginForm />)

    expect(screen.getByLabelText('账号')).toBeInTheDocument()
    expect(screen.getByLabelText('密码')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '登录' })).toBeInTheDocument()
    expect(screen.queryByText(/github/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/forgot/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/sign up/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/忘记密码/)).not.toBeInTheDocument()
    expect(screen.queryByText(/注册/)).not.toBeInTheDocument()
  })

  it('submits credentials via authClient.signIn.username and calls onSuccess', async () => {
    const user = userEvent.setup()
    const onSuccess = vi.fn()
    let resolveSignIn: (value: {
      data: { user: { id: string } }
      error: null
    }) => void
    signInUsernameMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSignIn = resolve
        }),
    )

    render(<LoginForm onSuccess={onSuccess} />)

    await user.type(screen.getByLabelText('账号'), 'demo')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(signInUsernameMock).toHaveBeenCalledWith({
      username: 'demo',
      password: 'Password123!',
    })
    expect(screen.getByRole('button', { name: '登录中...' })).toBeDisabled()

    resolveSignIn!({ data: { user: { id: 'user-1' } }, error: null })

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1)
    })
  })

  it('displays an error message and skips onSuccess when signIn fails', async () => {
    const user = userEvent.setup()
    const onSuccess = vi.fn()
    signInUsernameMock.mockResolvedValue({
      data: null,
      error: { message: 'Invalid username or password', status: 401 },
    })

    render(<LoginForm onSuccess={onSuccess} />)

    await user.type(screen.getByLabelText('账号'), 'demo')
    await user.type(screen.getByLabelText('密码'), 'wrong')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('账号或密码错误')
    expect(onSuccess).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '登录' })).toBeEnabled()
  })
})
