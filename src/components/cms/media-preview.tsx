import { FileTextIcon, FilmIcon, ImageIcon } from 'lucide-react'

import type { MediaAssetItem } from '#/lib/cms-media'
import { cn } from '#/lib/utils'

export function formatMediaSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function getMediaKindLabel(mimeType: string): string {
  if (mimeType.startsWith('image/')) {
    return '图片'
  }
  if (mimeType === 'application/pdf') {
    return 'PDF'
  }
  if (mimeType === 'video/mp4') {
    return '视频'
  }
  return '文件'
}

export function MediaAssetThumbnail({
  asset,
  className,
}: {
  asset: Pick<MediaAssetItem, 'url' | 'filename' | 'mimeType' | 'alt'>
  className?: string
}) {
  if (asset.mimeType.startsWith('image/')) {
    return (
      <div
        className={cn(
          'flex items-center justify-center overflow-hidden rounded-md bg-muted',
          className,
        )}
      >
        <img
          src={asset.url}
          alt={asset.alt ?? asset.filename}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
    )
  }

  if (asset.mimeType === 'application/pdf') {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-1 rounded-md bg-muted text-muted-foreground',
          className,
        )}
      >
        <FileTextIcon className="size-8" />
        <span className="text-xs font-medium">PDF</span>
      </div>
    )
  }

  if (asset.mimeType === 'video/mp4') {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-1 rounded-md bg-muted text-muted-foreground',
          className,
        )}
      >
        <FilmIcon className="size-8" />
        <span className="text-xs font-medium">MP4</span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-md bg-muted text-muted-foreground',
        className,
      )}
    >
      <ImageIcon className="size-8" />
    </div>
  )
}
