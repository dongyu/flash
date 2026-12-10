import type { RowData } from '@tanstack/react-table'

import { Checkbox } from '#/components/ui/checkbox'
import type { DataTableColumnDef } from './types'

export interface CreateSelectionColumnOptions {
  id?: string
  selectAllAriaLabel?: string
  selectRowAriaLabel?: (rowIndex: number) => string
}

export function createSelectionColumn<TData extends RowData>(
  options?: CreateSelectionColumnOptions,
): DataTableColumnDef<TData> {
  const selectAllAriaLabel = options?.selectAllAriaLabel ?? '全选当前页'
  const selectRowAriaLabel =
    options?.selectRowAriaLabel ??
    ((rowIndex: number) => `选择第 ${rowIndex + 1} 行`)

  return {
    id: options?.id ?? 'select',
    enableSorting: false,
    enableHiding: false,
    meta: {
      headerClassName: 'w-10',
      cellClassName: 'w-10',
    },
    header: ({ table }) => {
      const isAllSelected = table.getIsAllPageRowsSelected()
      const isSomeSelected = table.getIsSomePageRowsSelected()

      return (
        <Checkbox
          aria-label={selectAllAriaLabel}
          checked={isAllSelected}
          indeterminate={!isAllSelected && isSomeSelected}
          className="data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground"
          onCheckedChange={(checked) =>
            table.toggleAllPageRowsSelected(Boolean(checked))
          }
        />
      )
    },
    cell: ({ row }) => (
      <Checkbox
        aria-label={selectRowAriaLabel(row.index)}
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onCheckedChange={(checked) => row.toggleSelected(Boolean(checked))}
      />
    ),
  }
}
