import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AvatarUpload } from '#/components/avatar-upload'
import { AVATAR_MAX_BYTES } from '#/lib/user-validation'

const originalFetch = globalThis.fetch
const originalImage = window.Image

beforeEach(() => {
  class MockLoadedImage {
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    complete = true
    naturalWidth = 64
    private currentSrc = ''

    get src() {
      return this.currentSrc
    }

    set src(value: string) {
      this.currentSrc = value
      queueMicrotask(() => {
        this.onload?.()
      })
    }
  }
  window.Image = MockLoadedImage as unknown as typeof Image
})

afterEach(() => {
  globalThis.fetch = originalFetch
  window.Image = originalImage
})

describe('AvatarUpload', () => {
  it('renders initials fallback when empty and preview image with clear action when value is provided', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    const { rerender } = render(
      <AvatarUpload
        value={null}
        onChange={onChange}
        name="Alice"
        username="alice"
      />,
    )

    expect(screen.getByText('A')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '清除头像' }),
    ).not.toBeInTheDocument()

    rerender(
      <AvatarUpload
        value="/api/files/avatars/alice.png"
        onChange={onChange}
        name="Alice"
        username="alice"
      />,
    )

    expect(await screen.findByRole('img', { name: 'Alice' })).toHaveAttribute(
      'src',
      '/api/files/avatars/alice.png',
    )

    await user.click(screen.getByRole('button', { name: '清除头像' }))
    expect(onChange).toHaveBeenCalledWith(null)
  })

  it('validates file type and size <= 2MB client-side without calling fetch', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const fetchMock = vi.fn<typeof fetch>()
    globalThis.fetch = fetchMock

    render(<AvatarUpload value={null} onChange={vi.fn()} name="Bob" />)

    const input = screen.getByLabelText('选择头像文件')

    const badTypeFile = new File(['gif-data'], 'bad.gif', { type: 'image/gif' })
    await user.upload(input, badTypeFile)
    expect(screen.getByRole('alert')).toHaveTextContent(
      '仅支持 JPG、PNG 或 WebP 格式的图片',
    )
    expect(fetchMock).not.toHaveBeenCalled()

    const oversizedFile = new File(
      [new Uint8Array(AVATAR_MAX_BYTES + 1)],
      'big.png',
      { type: 'image/png' },
    )
    await user.upload(input, oversizedFile)
    expect(screen.getByRole('alert')).toHaveTextContent(
      '头像文件大小不能超过 2MB',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uploads valid image to /api/upload with prefix=avatars and visibility=public and invokes onChange', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          key: 'avatars/123-avatar.webp',
          url: '/api/files/avatars/123-avatar.webp',
          visibility: 'public',
        },
        { status: 201 },
      ),
    )
    globalThis.fetch = fetchMock

    render(<AvatarUpload value={null} onChange={onChange} name="Carol" />)

    const file = new File(['webp-bytes'], 'avatar.webp', { type: 'image/webp' })
    await user.upload(screen.getByLabelText('选择头像文件'), file)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    const [requestUrl, requestInit] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ]
    expect(requestUrl).toBe('/api/upload')
    expect(requestInit.method).toBe('POST')
    expect(requestInit.body).toBeInstanceOf(FormData)
    const formData = requestInit.body as FormData
    expect(formData.get('prefix')).toBe('avatars')
    expect(formData.get('visibility')).toBe('public')
    expect(formData.get('file')).toBe(file)

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(
        '/api/files/avatars/123-avatar.webp',
      )
    })
  })

  it('displays error message when upload fails', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ error: 'Upload storage unavailable' }, { status: 500 }),
      )
    globalThis.fetch = fetchMock

    render(<AvatarUpload value={null} onChange={onChange} name="Dave" />)

    const file = new File(['jpg-bytes'], 'avatar.jpg', { type: 'image/jpeg' })
    await user.upload(screen.getByLabelText('选择头像文件'), file)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Upload storage unavailable',
    )
    expect(onChange).not.toHaveBeenCalled()
  })
})
