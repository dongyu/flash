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

  it('shows Chinese required validation errors and prevents submission when username and password are empty', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)

    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByText('请输入账号')).toBeInTheDocument()
    expect(screen.getByText('请输入密码')).toBeInTheDocument()
    expect(signInUsernameMock).not.toHaveBeenCalled()
  })

  it('trims leading and trailing spaces from username before validating and submitting', async () => {
    const user = userEvent.setup()
    signInUsernameMock.mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null,
    })

    render(<LoginForm />)

    await user.type(screen.getByLabelText('账号'), '  demo_1.a  ')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(signInUsernameMock).toHaveBeenCalledWith({
      username: 'demo_1.a',
      password: 'Password123!',
    })
  })

  it('treats whitespace-only username as empty and prevents submission', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)

    await user.type(screen.getByLabelText('账号'), '   ')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByText('请输入账号')).toBeInTheDocument()
    expect(signInUsernameMock).not.toHaveBeenCalled()
  })

  it('validates username length (3-30) and allowed characters immediately without submitting', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)

    const usernameInput = screen.getByLabelText('账号')
    const passwordInput = screen.getByLabelText('密码')
    const submitButton = screen.getByRole('button', { name: '登录' })

    await user.type(passwordInput, 'Password123!')

    await user.type(usernameInput, 'ab')
    expect(
      await screen.findByText('账号长度至少为 3 个字符'),
    ).toBeInTheDocument()
    await user.click(submitButton)
    expect(signInUsernameMock).not.toHaveBeenCalled()

    await user.clear(usernameInput)
    await user.type(usernameInput, 'a'.repeat(31))
    expect(
      await screen.findByText('账号长度不能超过 30 个字符'),
    ).toBeInTheDocument()
    await user.click(submitButton)
    expect(signInUsernameMock).not.toHaveBeenCalled()

    await user.clear(usernameInput)
    await user.type(usernameInput, 'user@name')
    expect(
      await screen.findByText('账号只能包含字母、数字、下划线和点号'),
    ).toBeInTheDocument()
    await user.click(submitButton)
    expect(signInUsernameMock).not.toHaveBeenCalled()
  })

  it('accepts boundary valid usernames of 3 and 30 characters', async () => {
    const user = userEvent.setup()
    signInUsernameMock.mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null,
    })

    render(<LoginForm />)

    const usernameInput = screen.getByLabelText('账号')
    const passwordInput = screen.getByLabelText('密码')
    const submitButton = screen.getByRole('button', { name: '登录' })

    await user.type(usernameInput, 'a_1')
    await user.type(passwordInput, 'Password123!')
    await user.click(submitButton)

    expect(signInUsernameMock).toHaveBeenCalledWith({
      username: 'a_1',
      password: 'Password123!',
    })

    signInUsernameMock.mockClear()
    const thirtyChars = 'A'.repeat(30)
    await user.clear(usernameInput)
    await user.type(usernameInput, thirtyChars)
    await user.click(submitButton)

    expect(signInUsernameMock).toHaveBeenCalledWith({
      username: thirtyChars,
      password: 'Password123!',
    })
  })

  it('allows any non-empty password without length or complexity restrictions', async () => {
    const user = userEvent.setup()
    signInUsernameMock.mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null,
    })

    render(<LoginForm />)

    await user.type(screen.getByLabelText('账号'), 'demo')
    await user.type(screen.getByLabelText('密码'), '1')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(signInUsernameMock).toHaveBeenCalledWith({
      username: 'demo',
      password: '1',
    })
  })

  it('toggles password visibility via accessible click and keyboard interactions without submitting', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)

    const passwordInput = screen.getByLabelText('密码')
    expect(passwordInput).toHaveAttribute('type', 'password')

    const showButton = screen.getByRole('button', { name: '显示密码' })
    expect(showButton).toHaveAttribute('aria-pressed', 'false')
    expect(showButton).toHaveAttribute('aria-controls', 'password')

    await user.click(showButton)
    expect(passwordInput).toHaveAttribute('type', 'text')

    const hideButton = screen.getByRole('button', { name: '隐藏密码' })
    expect(hideButton).toHaveAttribute('aria-pressed', 'true')

    hideButton.focus()
    await user.keyboard('{Enter}')
    expect(passwordInput).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: '显示密码' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(signInUsernameMock).not.toHaveBeenCalled()
  })

  it('prevents duplicate submissions while login request is pending', async () => {
    const user = userEvent.setup()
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

    render(<LoginForm />)

    await user.type(screen.getByLabelText('账号'), 'demo')
    await user.type(screen.getByLabelText('密码'), 'Password123!')

    const submitButton = screen.getByRole('button', { name: '登录' })
    await user.click(submitButton)

    const loadingButton = screen.getByRole('button', { name: '登录中...' })
    expect(loadingButton).toBeDisabled()
    await user.click(loadingButton)
    expect(signInUsernameMock).toHaveBeenCalledTimes(1)

    resolveSignIn!({ data: { user: { id: 'user-1' } }, error: null })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '登录' })).toBeEnabled()
    })
  })

  it('sanitizes user-not-found and invalid-credential errors to a unified Chinese message', async () => {
    const user = userEvent.setup()
    const onSuccess = vi.fn()
    signInUsernameMock.mockResolvedValue({
      data: null,
      error: {
        code: 'USER_NOT_FOUND',
        message: 'User not found',
        status: 401,
      },
    })

    render(<LoginForm onSuccess={onSuccess} />)

    await user.type(screen.getByLabelText('账号'), 'unknown_user')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('账号或密码错误')
    expect(screen.queryByText(/not found/i)).not.toBeInTheDocument()
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('surfaces disabled account message when signIn fails with USER_DISABLED or 403 disabled error', async () => {
    const user = userEvent.setup()
    const onSuccess = vi.fn()

    signInUsernameMock
      .mockResolvedValueOnce({
        data: null,
        error: {
          code: 'USER_DISABLED',
          message: '账号已被禁用，无法登录',
          status: 403,
        },
      })
      .mockResolvedValueOnce({
        data: null,
        error: {
          status: 403,
          message: '账号已被禁用，无法登录',
        },
      })

    render(<LoginForm onSuccess={onSuccess} />)

    await user.type(screen.getByLabelText('账号'), 'disabled_user')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '账号已被禁用，无法登录',
    )
    expect(onSuccess).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '账号已被禁用，无法登录',
    )
    expect(onSuccess).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '登录' })).toBeEnabled()
  })

  it('shows a friendly Chinese retry error when a network or server error occurs', async () => {
    const user = userEvent.setup()
    const onSuccess = vi.fn()

    signInUsernameMock.mockResolvedValueOnce({
      data: null,
      error: { status: 500, message: 'Database connection failed' },
    })

    render(<LoginForm onSuccess={onSuccess} />)

    await user.type(screen.getByLabelText('账号'), 'demo')
    await user.type(screen.getByLabelText('密码'), 'Password123!')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '登录失败，请稍后重试',
    )
    expect(
      screen.queryByText(/Database connection failed/i),
    ).not.toBeInTheDocument()
    expect(onSuccess).not.toHaveBeenCalled()

    signInUsernameMock.mockRejectedValueOnce(new Error('Network error'))
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '登录失败，请稍后重试',
    )
    expect(screen.getByRole('button', { name: '登录' })).toBeEnabled()
  })
})
