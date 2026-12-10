import type { ComponentProps } from 'react'
import { cn } from 'cn'

export function DataTableToolbar({
  className,
  children,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="data-table-toolbar"
      className={cn(
        'flex flex-wrap items-center justify-between gap-2',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
