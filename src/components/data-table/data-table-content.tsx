import { AlertCircleIcon } from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import type { Row, RowData } from '@tanstack/react-table'
import { cn } from 'cn'

import { Alert, AlertAction, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { DataTableEmpty } from './data-table-empty'
import { useDataTableContext } from './data-table'
import type {
  DataTableColumnAlign,
  DataTableColumnMeta,
  DataTableFeatures,
} from './types'

const ALIGN_CLASS_MAP: Record<DataTableColumnAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
}

function getColumnAlignClass(column: {
  columnDef: { meta?: DataTableColumnMeta }
}): string | undefined {
  const align = column.columnDef.meta?.align
  return align ? ALIGN_CLASS_MAP[align] : undefined
}

function getAriaSort(
  sorted: false | 'asc' | 'desc',
): 'ascending' | 'descending' | 'none' {
  if (sorted === 'asc') {
    return 'ascending'
  }
  if (sorted === 'desc') {
    return 'descending'
  }
  return 'none'
}

const INTERACTIVE_ELEMENT_SELECTOR =
  'button, a, input, select, textarea, [role="button"], [role="checkbox"], [role="menuitem"], [role="link"], [data-row-click-ignore]'

function isInteractiveTarget(
  target: EventTarget | null,
  currentTarget: HTMLElement,
): boolean {
  if (!(target instanceof Element)) {
    return false
  }
  const interactiveAncestor = target.closest(INTERACTIVE_ELEMENT_SELECTOR)
  return (
    interactiveAncestor !== null && currentTarget.contains(interactiveAncestor)
  )
}

export interface DataTableContentProps<TData extends RowData = RowData> {
  onRowClick?: (rowData: TData, row: Row<DataTableFeatures, TData>) => void
  skeletonRowCount?: number
  empty?: ReactNode
  retryLabel?: string
  className?: string
  tableClassName?: string
}

export function DataTableContent<TData extends RowData = RowData>({
  onRowClick,
  skeletonRowCount = 5,
  empty,
  retryLabel = '重试',
  className,
  tableClassName,
}: DataTableContentProps<TData>) {
  const { instance, isLoading, error, onRetry } = useDataTableContext<TData>()
  const { table } = instance
  const rows = table.getRowModel().rows
  const visibleColumns = table.getVisibleLeafColumns()
  const headerGroups = table.getHeaderGroups()

  const handleRowClick = (
    event: MouseEvent<HTMLTableRowElement>,
    row: Row<DataTableFeatures, TData>,
  ) => {
    if (!onRowClick || event.defaultPrevented) {
      return
    }
    if (isInteractiveTarget(event.target, event.currentTarget)) {
      return
    }
    onRowClick(row.original, row)
  }

  return (
    <div
      data-slot="data-table-content"
      className={cn('flex flex-col gap-3', className)}
    >
      {error ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{error}</AlertDescription>
          {onRetry ? (
            <AlertAction>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRetry}
              >
                {retryLabel}
              </Button>
            </AlertAction>
          ) : null}
        </Alert>
      ) : null}

      {!isLoading && rows.length === 0 && !error
        ? (empty ?? <DataTableEmpty />)
        : null}

      {isLoading || rows.length > 0 ? (
        <Table
          aria-busy={isLoading || undefined}
          className={cn(
            isLoading && rows.length > 0
              ? 'pointer-events-none opacity-60 transition-opacity'
              : undefined,
            tableClassName,
          )}
        >
          <TableHeader>
            {headerGroups.map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta
                  const alignClass = getColumnAlignClass(header.column)
                  const ariaSort =
                    !header.isPlaceholder && header.column.getCanSort()
                      ? getAriaSort(header.column.getIsSorted())
                      : undefined
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={ariaSort}
                      className={cn(alignClass, meta?.headerClassName)}
                    >
                      {header.isPlaceholder ? null : (
                        <table.FlexRender header={header} />
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isLoading && rows.length === 0
              ? Array.from({ length: skeletonRowCount }, (_, rowIndex) => (
                  <TableRow
                    key={`skeleton-${rowIndex}`}
                    data-slot="data-table-skeleton-row"
                  >
                    {visibleColumns.map((column) => {
                      const meta = column.columnDef.meta
                      const alignClass = getColumnAlignClass(column)
                      return (
                        <TableCell
                          key={column.id}
                          className={cn(alignClass, meta?.cellClassName)}
                        >
                          <Skeleton className="h-5 w-full" />
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))
              : rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? 'selected' : undefined}
                    className={cn(onRowClick ? 'cursor-pointer' : undefined)}
                    onClick={
                      onRowClick
                        ? (event) => handleRowClick(event, row)
                        : undefined
                    }
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta
                      const alignClass = getColumnAlignClass(cell.column)
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(alignClass, meta?.cellClassName)}
                        >
                          <table.FlexRender cell={cell} />
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      ) : null}
    </div>
  )
}
