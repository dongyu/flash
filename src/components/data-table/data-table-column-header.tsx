import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react'
import type { Column, RowData } from '@tanstack/react-table'
import { cn } from 'cn'

import { Button } from '#/components/ui/button'
import type { DataTableFeatures } from './types'

const SORT_STATE_LABEL_MAP = {
  asc: '升序',
  desc: '降序',
  none: '未排序',
} as const

export interface DataTableColumnHeaderProps<
  TData extends RowData,
  TValue = unknown,
> {
  column: Column<DataTableFeatures, TData, TValue>
  title: string
  className?: string
}

export function DataTableColumnHeader<TData extends RowData, TValue = unknown>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <div className={cn(className)}>{title}</div>
  }

  const sorted = column.getIsSorted()
  const sortState = sorted || 'none'
  const SortIcon =
    sorted === 'asc'
      ? ArrowUpIcon
      : sorted === 'desc'
        ? ArrowDownIcon
        : ArrowUpDownIcon

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-sort={sortState}
      aria-label={`按${title}排序（当前：${SORT_STATE_LABEL_MAP[sortState]}）`}
      className={cn('-ml-2', className)}
      onClick={column.getToggleSortingHandler()}
    >
      <span>{title}</span>
      <SortIcon data-icon="inline-end" aria-hidden="true" />
    </Button>
  )
}
