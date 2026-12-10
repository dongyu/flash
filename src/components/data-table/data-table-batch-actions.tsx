import type { ReactNode } from 'react'
import type { RowData } from '@tanstack/react-table'
import { cn } from 'cn'

import { Button } from '#/components/ui/button'
import { useDataTableContext } from './data-table'

export interface DataTableBatchActionsContext<TData extends RowData = RowData> {
  selectedCount: number
  selectedRowIds: string[]
  selectedRows: TData[]
  clearSelection: () => void
}

export interface DataTableBatchActionsProps<TData extends RowData = RowData> {
  children?:
    ReactNode | ((context: DataTableBatchActionsContext<TData>) => ReactNode)
  clearLabel?: string
  formatSelectedCount?: (count: number) => string
  className?: string
}

export function DataTableBatchActions<TData extends RowData = RowData>({
  children,
  clearLabel = '清空选择',
  formatSelectedCount = (count) => `已选 ${count} 项`,
  className,
}: DataTableBatchActionsProps<TData>) {
  const { instance } = useDataTableContext<TData>()
  const { table } = instance
  const rowSelection = table.state.rowSelection

  const selectedRowIds = Object.keys(rowSelection).filter((id) =>
    Boolean(rowSelection[id]),
  )
  const selectedCount = selectedRowIds.length

  if (selectedCount === 0) {
    return null
  }

  const clearSelection = () => {
    table.resetRowSelection(true)
  }

  const selectedRows = table
    .getSelectedRowModel()
    .rows.map((row) => row.original)

  return (
    <div
      data-slot="data-table-batch-actions"
      className={cn(
        'flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 px-3 py-1.5 text-sm',
        className,
      )}
    >
      <span className="font-medium text-foreground">
        {formatSelectedCount(selectedCount)}
      </span>
      {typeof children === 'function'
        ? children({
            selectedCount,
            selectedRowIds,
            selectedRows,
            clearSelection,
          })
        : children}
      <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
        {clearLabel}
      </Button>
    </div>
  )
}
