import { useCallback, useMemo, useState } from 'react'
import { functionalUpdate, useTable } from '@tanstack/react-table'
import type { PaginationState, RowData, Updater } from '@tanstack/react-table'

import { dataTableFeatures } from './types'
import type { DataTableInstance, UseDataTableOptions } from './types'

const EMPTY_DATA: never[] = []
const DEFAULT_PAGE_SIZE = 10

export function useDataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  manualPagination = false,
  manualSorting = false,
  manualFiltering = false,
  page,
  defaultPage = 1,
  pageSize,
  defaultPageSize = DEFAULT_PAGE_SIZE,
  total,
  onPageChange,
  onPageSizeChange,
  sorting,
  onSortingChange,
  columnVisibility,
  onColumnVisibilityChange,
  rowSelection,
  onRowSelectionChange,
  enableRowSelection,
  columnFilters,
  onColumnFiltersChange,
  globalFilter,
  onGlobalFilterChange,
  autoResetPageIndex,
  initialState,
}: UseDataTableOptions<TData>): DataTableInstance<TData> {
  const stableData = data.length === 0 ? (EMPTY_DATA as TData[]) : data

  const [internalPagination, setInternalPagination] = useState<PaginationState>(
    () => ({
      pageIndex: Math.max(0, defaultPage - 1),
      pageSize: defaultPageSize,
    }),
  )

  const currentPageIndex =
    page !== undefined ? Math.max(0, page - 1) : internalPagination.pageIndex
  const currentPageSize =
    pageSize !== undefined ? pageSize : internalPagination.pageSize

  const paginationState = useMemo<PaginationState>(
    () => ({
      pageIndex: currentPageIndex,
      pageSize: currentPageSize,
    }),
    [currentPageIndex, currentPageSize],
  )

  const handlePaginationChange = useCallback(
    (updater: Updater<PaginationState>) => {
      const next = functionalUpdate(updater, paginationState)
      const normalized: PaginationState =
        next.pageSize !== paginationState.pageSize
          ? { pageIndex: 0, pageSize: next.pageSize }
          : { pageIndex: Math.max(0, next.pageIndex), pageSize: next.pageSize }

      if (page === undefined || pageSize === undefined) {
        setInternalPagination(normalized)
      }

      if (normalized.pageSize !== paginationState.pageSize) {
        onPageSizeChange?.(normalized.pageSize)
        if (normalized.pageIndex !== paginationState.pageIndex) {
          onPageChange?.(normalized.pageIndex + 1)
        }
      } else if (normalized.pageIndex !== paginationState.pageIndex) {
        onPageChange?.(normalized.pageIndex + 1)
      }
    },
    [onPageChange, onPageSizeChange, page, pageSize, paginationState],
  )

  const table = useTable({
    features: dataTableFeatures,
    data: stableData,
    columns,
    getRowId,
    manualPagination,
    manualSorting,
    manualFiltering,
    rowCount: manualPagination ? (total ?? stableData.length) : undefined,
    autoResetPageIndex,
    enableRowSelection,
    initialState,
    state: {
      pagination: paginationState,
      ...(sorting !== undefined ? { sorting } : {}),
      ...(columnVisibility !== undefined ? { columnVisibility } : {}),
      ...(rowSelection !== undefined ? { rowSelection } : {}),
      ...(columnFilters !== undefined ? { columnFilters } : {}),
      ...(globalFilter !== undefined ? { globalFilter } : {}),
    },
    onPaginationChange: handlePaginationChange,
    ...(onSortingChange ? { onSortingChange } : {}),
    ...(onColumnVisibilityChange ? { onColumnVisibilityChange } : {}),
    ...(onRowSelectionChange ? { onRowSelectionChange } : {}),
    ...(onColumnFiltersChange ? { onColumnFiltersChange } : {}),
    ...(onGlobalFilterChange ? { onGlobalFilterChange } : {}),
  })

  const resolvedTotal = manualPagination
    ? (total ?? stableData.length)
    : table.getRowCount()
  const resolvedPageCount =
    currentPageSize > 0 ? Math.ceil(resolvedTotal / currentPageSize) : 0
  const currentPage = currentPageIndex + 1

  const setPage = useCallback(
    (nextPage: number) => {
      const boundedPage =
        resolvedPageCount > 0
          ? Math.min(Math.max(1, nextPage), resolvedPageCount)
          : 1
      handlePaginationChange({
        pageIndex: boundedPage - 1,
        pageSize: currentPageSize,
      })
    },
    [currentPageSize, handlePaginationChange, resolvedPageCount],
  )

  const setPageSize = useCallback(
    (nextPageSize: number) => {
      handlePaginationChange({
        pageIndex: 0,
        pageSize: nextPageSize,
      })
    },
    [handlePaginationChange],
  )

  return {
    table,
    page: currentPage,
    pageSize: currentPageSize,
    pageCount: resolvedPageCount,
    total: resolvedTotal,
    manualPagination,
    setPage,
    setPageSize,
  }
}
