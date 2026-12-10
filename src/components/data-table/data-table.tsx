import { createContext, useContext, useMemo } from 'react'
import type { ReactNode } from 'react'
import type { RowData } from '@tanstack/react-table'
import { cn } from 'cn'

import type { DataTableContextValue, DataTableInstance } from './types'

const DataTableContext = createContext<DataTableContextValue<any> | null>(null)

export function useOptionalDataTableContext<
  TData extends RowData = RowData,
>(): DataTableContextValue<TData> | null {
  return useContext(DataTableContext) as DataTableContextValue<TData> | null
}

export function useDataTableContext<
  TData extends RowData = RowData,
>(): DataTableContextValue<TData> {
  const context = useContext(DataTableContext)
  if (!context) {
    throw new Error('useDataTableContext must be used within <DataTable>')
  }
  return context as DataTableContextValue<TData>
}

export interface DataTableProps<TData extends RowData> {
  table: DataTableInstance<TData>
  isLoading?: boolean
  error?: string | Error | null
  onRetry?: () => void
  hasActiveFilters?: boolean
  onResetFilters?: () => void
  className?: string
  children: ReactNode
}

function normalizeError(
  error: string | Error | null | undefined,
): string | null {
  if (!error) {
    return null
  }
  if (typeof error === 'string') {
    return error
  }
  return error.message || '加载失败，请稍后重试'
}

export function DataTable<TData extends RowData>({
  table,
  isLoading = false,
  error,
  onRetry,
  hasActiveFilters = false,
  onResetFilters,
  className,
  children,
}: DataTableProps<TData>) {
  const errorMessage = normalizeError(error)

  const contextValue = useMemo<DataTableContextValue<TData>>(
    () => ({
      instance: table,
      isLoading,
      error: errorMessage,
      onRetry,
      hasActiveFilters,
      onResetFilters,
    }),
    [table, isLoading, errorMessage, onRetry, hasActiveFilters, onResetFilters],
  )

  return (
    <DataTableContext.Provider value={contextValue}>
      <div
        data-slot="data-table"
        className={cn('flex flex-col gap-4', className)}
      >
        {children}
      </div>
    </DataTableContext.Provider>
  )
}
