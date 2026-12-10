import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MoreHorizontalIcon,
} from 'lucide-react'
import { cn } from 'cn'

import { Button } from '#/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { useDataTableContext } from './data-table'

export interface DataTablePaginationLabels {
  previous?: string
  next?: string
  pageSizeAriaLabel?: string
  pageAriaLabel?: (page: number) => string
  formatInfo?: (params: {
    page: number
    pageCount: number
    total: number
  }) => string
  formatSelectedCount?: (count: number) => string
  formatPageSizeOption?: (size: number) => string
}

export interface DataTablePaginationProps {
  pageSizeOptions?: number[]
  labels?: DataTablePaginationLabels
  className?: string
}

type PageToken = number | 'ellipsis-start' | 'ellipsis-end'

function getPageTokens(currentPage: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  const tokens: PageToken[] = [1]
  const windowStart = Math.max(2, currentPage - 1)
  const windowEnd = Math.min(totalPages - 1, currentPage + 1)

  if (windowStart > 2) {
    tokens.push('ellipsis-start')
  }

  for (let page = windowStart; page <= windowEnd; page += 1) {
    tokens.push(page)
  }

  if (windowEnd < totalPages - 1) {
    tokens.push('ellipsis-end')
  }

  tokens.push(totalPages)
  return tokens
}

function defaultFormatInfo({
  page,
  pageCount,
  total,
}: {
  page: number
  pageCount: number
  total: number
}) {
  const displayPage = pageCount === 0 ? 0 : page
  return `第 ${displayPage} / ${pageCount} 页，共 ${total} 条`
}

export function DataTablePagination({
  pageSizeOptions,
  labels,
  className,
}: DataTablePaginationProps) {
  const { instance, isLoading } = useDataTableContext()
  const { page, pageSize, pageCount, total, setPage, setPageSize } = instance

  const previousLabel = labels?.previous ?? '上一页'
  const nextLabel = labels?.next ?? '下一页'
  const pageSizeAriaLabel = labels?.pageSizeAriaLabel ?? '每页条数'
  const formatInfo = labels?.formatInfo ?? defaultFormatInfo
  const formatSelectedCount =
    labels?.formatSelectedCount ?? ((count: number) => `已选 ${count} 项`)
  const formatPageSizeOption =
    labels?.formatPageSizeOption ?? ((size: number) => `${size} 条/页`)

  const rowSelection = instance.table.state.rowSelection
  const selectedCount = Object.keys(rowSelection).filter((id) =>
    Boolean(rowSelection[id]),
  ).length
  const pageAriaLabel =
    labels?.pageAriaLabel ?? ((targetPage: number) => `第 ${targetPage} 页`)

  const pageTokens = getPageTokens(page, pageCount)
  const hasPageSizeOptions =
    Array.isArray(pageSizeOptions) && pageSizeOptions.length > 0

  const selectItems = hasPageSizeOptions
    ? pageSizeOptions.map((size) => ({
        value: String(size),
        label: formatPageSizeOption(size),
      }))
    : []

  return (
    <div
      data-slot="data-table-pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-4 text-sm',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
        {selectedCount > 0 ? (
          <span data-slot="data-table-pagination-selected">
            {formatSelectedCount(selectedCount)}
          </span>
        ) : null}
        <span>{formatInfo({ page, pageCount, total })}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {hasPageSizeOptions ? (
          <Select
            value={String(pageSize)}
            onValueChange={(nextValue) => {
              if (!nextValue) {
                return
              }
              const parsed = Number(nextValue)
              if (Number.isFinite(parsed) && parsed > 0) {
                setPageSize(parsed)
              }
            }}
            items={selectItems}
            disabled={isLoading}
          >
            <SelectTrigger
              aria-label={pageSizeAriaLabel}
              size="sm"
              className="w-28"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {formatPageSizeOption(size)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <nav aria-label="分页导航" className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading || page <= 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeftIcon data-icon="inline-start" />
            {previousLabel}
          </Button>

          {pageTokens.map((token) =>
            typeof token === 'number' ? (
              <Button
                key={token}
                type="button"
                variant={token === page ? 'default' : 'outline'}
                size="sm"
                aria-label={pageAriaLabel(token)}
                aria-current={token === page ? 'page' : undefined}
                disabled={isLoading}
                onClick={() => setPage(token)}
              >
                {token}
              </Button>
            ) : (
              <span
                key={token}
                aria-hidden="true"
                data-slot="pagination-ellipsis"
                className="flex size-7 items-center justify-center text-muted-foreground"
              >
                <MoreHorizontalIcon className="size-4" />
              </span>
            ),
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading || pageCount === 0 || page >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            {nextLabel}
            <ChevronRightIcon data-icon="inline-end" />
          </Button>
        </nav>
      </div>
    </div>
  )
}
