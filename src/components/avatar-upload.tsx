import { Loader2, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'

import { Avatar, AvatarFallback, AvatarImage } from '#/components/ui/avatar'
import { Button } from '#/components/ui/button'
import {
  AVATAR_ACCEPTED_MIME_TYPES,
  getUserInitials,
  validateAvatarFile,
} from '#/lib/user-validation'

export interface AvatarUploadProps {
  value?: string | null
  onChange: (nextUrl: string | null) => void
  name?: string | null
  username?: string | null
  disabled?: boolean
  onUploadingChange?: (uploading: boolean) => void
}

const ACCEPT_ATTR = AVATAR_ACCEPTED_MIME_TYPES.join(',')

export function AvatarUpload({
  value,
  onChange,
  name,
  username,
  disabled = false,
  onUploadingChange,
}: AvatarUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const initials = getUserInitials(name, username)
  const displayAlt = name?.trim() || username?.trim() || '用户头像'

  function updateUploading(next: boolean) {
    setIsUploading(next)
    onUploadingChange?.(next)
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }

    const validation = validateAvatarFile(file)
    if (!validation.valid) {
      setErrorMessage(validation.error)
      return
    }

    setErrorMessage(null)
    updateUploading(true)

    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('prefix', 'avatars')
      formData.append('visibility', 'public')

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      })

      const payload = (await response.json().catch(() => null)) as {
        url?: string
        error?: string
      } | null

      if (!response.ok || !payload?.url) {
        setErrorMessage(payload?.error ?? '头像上传失败，请稍后重试')
        return
      }

      onChange(payload.url)
    } catch {
      setErrorMessage('头像上传失败，请稍后重试')
    } finally {
      updateUploading(false)
    }
  }

  function handleClear() {
    setErrorMessage(null)
    if (inputRef.current) {
      inputRef.current.value = ''
    }
    onChange(null)
  }

  const controlsDisabled = disabled || isUploading

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <Avatar className="size-16 text-lg">
          <AvatarImage src={value ?? undefined} alt={displayAlt} />
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT_ATTR}
              aria-label="选择头像文件"
              className="sr-only"
              disabled={controlsDisabled}
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={controlsDisabled}
              onClick={() => inputRef.current?.click()}
            >
              {isUploading ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  <span>上传中...</span>
                </>
              ) : (
                <>
                  <Upload aria-hidden="true" />
                  <span>{value ? '更换头像' : '上传头像'}</span>
                </>
              )}
            </Button>
            {value ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={controlsDisabled}
                onClick={handleClear}
              >
                <Trash2 aria-hidden="true" />
                <span>清除头像</span>
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            支持 JPG、PNG、WebP 格式，大小不超过 2MB
          </p>
        </div>
      </div>
      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </div>
  )
}
