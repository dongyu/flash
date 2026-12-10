import { InboxIcon, SearchXIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '#/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
import { useDataTableContext } from './data-table'

export interface DataTableEmptyProps {
  hasActiveFilters?: boolean
  onResetFilters?: () => void
  title?: ReactNode
  description?: ReactNode
  icon?: ReactNode
  resetLabel?: string
  action?: ReactNode
  className?: string
  children?: ReactNode
}

export function DataTableEmpty({
  hasActiveFilters: hasActiveFiltersProp,
  onResetFilters: onResetFiltersProp,
  title,
  description,
  icon,
  resetLabel = '重置筛选',
  action,
  className,
  children,
}: DataTableEmptyProps) {
  const context = useDataTableContext()
  const hasActiveFilters = hasActiveFiltersProp ?? context.hasActiveFilters
  const onResetFilters = onResetFiltersProp ?? context.onResetFilters

  if (children) {
    return <Empty className={className}>{children}</Empty>
  }

  const resolvedTitle = title ?? (hasActiveFilters ? '无匹配结果' : '暂无数据')
  const resolvedDescription =
    description ??
    (hasActiveFilters
      ? '请尝试调整搜索或筛选条件后再试'
      : '当前没有可展示的数据记录')
  const resolvedIcon =
    icon ?? (hasActiveFilters ? <SearchXIcon /> : <InboxIcon />)

  return (
    <Empty className={className}>
      <EmptyHeader>
        <EmptyMedia variant="icon">{resolvedIcon}</EmptyMedia>
        <EmptyTitle>{resolvedTitle}</EmptyTitle>
        <EmptyDescription>{resolvedDescription}</EmptyDescription>
      </EmptyHeader>
      {action ? (
        <EmptyContent>{action}</EmptyContent>
      ) : hasActiveFilters && onResetFilters ? (
        <EmptyContent>
          <Button type="button" variant="outline" onClick={onResetFilters}>
            {resetLabel}
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  )
}
