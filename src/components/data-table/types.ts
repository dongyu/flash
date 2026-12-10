import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  metaHelper,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
} from '@tanstack/react-table'
import type {
  ColumnDef,
  ColumnFiltersState,
  ColumnVisibilityState,
  OnChangeFn,
  ReactTable,
  Row,
  RowData,
  RowSelectionState,
  SortingState,
} from '@tanstack/react-table'

export type DataTableColumnAlign = 'left' | 'center' | 'right'

export interface DataTableColumnMeta {
  label?: string
  align?: DataTableColumnAlign
  headerClassName?: string
  cellClassName?: string
}

export const dataTableFeatures = tableFeatures({
  columnMeta: metaHelper<DataTableColumnMeta>(),
  columnVisibilityFeature,
  columnFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  globalFilteringFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowSelectionFeature,
})

export type DataTableFeatures = typeof dataTableFeatures

export type DataTableColumnDef<TData extends RowData> = ColumnDef<
  DataTableFeatures,
  TData,
  any
>

export function createDataTableColumnHelper<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>()
}

export function getSelectedRowIds(rowSelection: RowSelectionState): string[] {
  return Object.keys(rowSelection).filter((id) => Boolean(rowSelection[id]))
}

export interface UseDataTableOptions<TData extends RowData> {
  data: TData[]
  columns: DataTableColumnDef<TData>[]
  getRowId?: (
    originalRow: TData,
    index: number,
    parent?: Row<DataTableFeatures, TData>,
  ) => string
  manualPagination?: boolean
  manualSorting?: boolean
  manualFiltering?: boolean
  page?: number
  defaultPage?: number
  pageSize?: number
  defaultPageSize?: number
  total?: number
  onPageChange?: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
  sorting?: SortingState
  onSortingChange?: OnChangeFn<SortingState>
  columnVisibility?: ColumnVisibilityState
  onColumnVisibilityChange?: OnChangeFn<ColumnVisibilityState>
  rowSelection?: RowSelectionState
  onRowSelectionChange?: OnChangeFn<RowSelectionState>
  enableRowSelection?:
    boolean | ((row: Row<DataTableFeatures, TData>) => boolean)
  columnFilters?: ColumnFiltersState
  onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>
  globalFilter?: string
  onGlobalFilterChange?: OnChangeFn<string>
  autoResetPageIndex?: boolean
  initialState?: {
    sorting?: SortingState
    columnVisibility?: ColumnVisibilityState
    rowSelection?: RowSelectionState
    columnFilters?: ColumnFiltersState
    globalFilter?: string
  }
}

export interface DataTableInstance<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>
  page: number
  pageSize: number
  pageCount: number
  total: number
  manualPagination: boolean
  setPage: (page: number) => void
  setPageSize: (pageSize: number) => void
}

export interface DataTableContextValue<TData extends RowData = RowData> {
  instance: DataTableInstance<TData>
  isLoading: boolean
  error: string | null
  onRetry?: () => void
  hasActiveFilters: boolean
  onResetFilters?: () => void
}
