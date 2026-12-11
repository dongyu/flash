import { useRef, useState } from 'react'
import { DownloadIcon, Loader2Icon } from 'lucide-react'
import { cn } from 'cn'

import { Button } from '#/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { useDataTableContext } from './data-table'
import { getSelectedRowIds } from './types'

export type DataTableExportScope = 'all' | 'selected'

export interface DataTableExportParams {
  scope: DataTableExportScope
  selectedRowIds: string[]
}

export interface DataTableExportProps {
  onExport: (params: DataTableExportParams) => Promise<Response>
  defaultFilename?: string
  label?: string
  exportingLabel?: string
  className?: string
  onError?: (message: string) => void
}

function parseFilenameFromContentDisposition(
  contentDisposition: string | null,
  fallback: string,
): string {
  if (!contentDisposition) {
    return fallback
  }

  const utf8Match = contentDisposition.match(
    /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\r\n]+)/,
  )
  if (utf8Match?.[1]) {
    const raw = utf8Match[1].trim().replace(/^["']|["']$/g, '')
    try {
      const decoded = decodeURIComponent(raw)
      if (decoded) {
        return decoded
      }
    } catch {
      if (raw) {
        return raw
      }
    }
  }

  const quotedMatch = contentDisposition.match(/filename\s*=\s*"([^"]+)"/)
  if (quotedMatch?.[1]?.trim()) {
    return quotedMatch[1].trim()
  }

  const plainMatch = contentDisposition.match(/filename\s*=\s*([^;\r\n]+)/)
  if (plainMatch?.[1]?.trim()) {
    return plainMatch[1].trim().replace(/^["']|["']$/g, '')
  }

  return fallback
}

async function parseErrorResponse(response: Response): Promise<string> {
  const fallback = `导出失败（${response.status}）`
  try {
    const text = await response.text()
    if (!text.trim()) {
      return fallback
    }
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed && typeof parsed === 'object') {
        if (
          'error' in parsed &&
          typeof parsed.error === 'string' &&
          parsed.error.trim()
        ) {
          return parsed.error.trim()
        }
        if (
          'message' in parsed &&
          typeof parsed.message === 'string' &&
          parsed.message.trim()
        ) {
          return parsed.message.trim()
        }
      }
    } catch {
      return text.trim()
    }
    return text.trim()
  } catch {
    return fallback
  }
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  document.body.appendChild(anchor)
  try {
    anchor.click()
  } finally {
    anchor.remove()
    URL.revokeObjectURL(objectUrl)
  }
}

export function DataTableExport({
  onExport,
  defaultFilename = 'export.csv',
  label = '导出',
  exportingLabel = '导出中...',
  className,
  onError,
}: DataTableExportProps) {
  const { instance, isLoading } = useDataTableContext()
  const selectedRowIds = getSelectedRowIds(instance.table.state.rowSelection)
  const selectedCount = selectedRowIds.length
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const inFlightRef = useRef(false)

  const isDisabled = isLoading || instance.total === 0 || isExporting

  const handleExport = async (scope: DataTableExportScope) => {
    if (isLoading || instance.total === 0 || inFlightRef.current) {
      return
    }

    inFlightRef.current = true
    setIsExporting(true)
    setExportError(null)

    try {
      const response = await onExport({
        scope,
        selectedRowIds: scope === 'selected' ? selectedRowIds : [],
      })

      if (!response.ok) {
        const message = await parseErrorResponse(response)
        setExportError(message)
        onError?.(message)
        return
      }

      const filename = parseFilenameFromContentDisposition(
        response.headers.get('content-disposition'),
        defaultFilename,
      )
      const blob = await response.blob()
      triggerBlobDownload(blob, filename)
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : '导出失败，请稍后重试'
      setExportError(message)
      onError?.(message)
    } finally {
      inFlightRef.current = false
      setIsExporting(false)
    }
  }

  const buttonLabel = isExporting ? exportingLabel : label
  const buttonIcon = isExporting ? (
    <Loader2Icon
      data-icon="inline-start"
      aria-hidden="true"
      className="animate-spin"
    />
  ) : (
    <DownloadIcon data-icon="inline-start" aria-hidden="true" />
  )

  return (
    <div
      data-slot="data-table-export"
      className={cn('inline-flex flex-wrap items-center gap-2', className)}
    >
      {selectedCount === 0 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isDisabled}
          onClick={() => void handleExport('all')}
        >
          {buttonIcon}
          {buttonLabel}
        </Button>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={isDisabled}
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDisabled}
              />
            }
          >
            {buttonIcon}
            {buttonLabel}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-44">
            <DropdownMenuItem
              disabled={isDisabled}
              onClick={() => void handleExport('selected')}
            >
              {`导出已选 ${selectedCount} 项`}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={isDisabled}
              onClick={() => void handleExport('all')}
            >
              导出全部匹配数据
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {exportError ? (
        <span role="alert" className="text-xs text-destructive">
          {exportError}
        </span>
      ) : null}
    </div>
  )
}
