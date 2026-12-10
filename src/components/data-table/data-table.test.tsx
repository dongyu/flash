import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import {
  DataTable,
  DataTableContent,
  DataTableEmpty,
  DataTablePagination,
  DataTableToolbar,
  createDataTableColumnHelper,
  useDataTable,
} from '#/components/data-table'

interface TestRow {
  id: string
  name: string
  score: number
}

const columnHelper = createDataTableColumnHelper<TestRow>()

const baseColumns = columnHelper.columns([
  columnHelper.accessor('name', {
    header: '名称',
    meta: {
      label: '名称',
      headerClassName: 'custom-name-header',
      cellClassName: 'custom-name-cell',
    },
  }),
  columnHelper.accessor('score', {
    header: '分数',
    meta: {
      label: '分数',
      align: 'right',
    },
  }),
])

const sampleRows: TestRow[] = [
  { id: '1', name: '条目一', score: 10 },
  { id: '2', name: '条目二', score: 20 },
  { id: '3', name: '条目三', score: 30 },
  { id: '4', name: '条目四', score: 40 },
  { id: '5', name: '条目五', score: 50 },
]

function ClientTableHarness({
  data = sampleRows,
  defaultPageSize = 2,
}: {
  data?: TestRow[]
  defaultPageSize?: number
}) {
  const table = useDataTable({
    data,
    columns: baseColumns,
    getRowId: (row) => row.id,
    defaultPageSize,
  })

  return (
    <DataTable table={table}>
      <DataTableToolbar>
        <span>工具栏内容</span>
      </DataTableToolbar>
      <DataTableContent />
      <DataTablePagination />
    </DataTable>
  )
}

describe('DataTable core', () => {
  it('supports client-side 1-based pagination and applies ColumnMeta alignment and classes', async () => {
    const user = userEvent.setup()
    render(<ClientTableHarness />)

    expect(screen.getByText('条目一')).toBeInTheDocument()
    expect(screen.getByText('条目二')).toBeInTheDocument()
    expect(screen.queryByText('条目三')).not.toBeInTheDocument()

    expect(screen.getByText('第 1 / 3 页，共 5 条')).toBeInTheDocument()

    const nameHeader = screen.getByRole('columnheader', { name: '名称' })
    const scoreHeader = screen.getByRole('columnheader', { name: '分数' })
    expect(nameHeader).toHaveClass('custom-name-header')
    expect(scoreHeader).toHaveClass('text-right')

    const firstRow = screen.getByText('条目一').closest('tr')
    expect(firstRow).not.toBeNull()
    const cells = within(firstRow as HTMLElement).getAllByRole('cell')
    expect(cells[0]).toHaveClass('custom-name-cell')
    expect(cells[1]).toHaveClass('text-right')

    await user.click(screen.getByRole('button', { name: '下一页' }))
    expect(screen.getByText('条目三')).toBeInTheDocument()
    expect(screen.getByText('条目四')).toBeInTheDocument()
    expect(screen.queryByText('条目一')).not.toBeInTheDocument()
    expect(screen.getByText('第 2 / 3 页，共 5 条')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '第 3 页' }))
    expect(screen.getByText('条目五')).toBeInTheDocument()
    expect(screen.getByText('第 3 / 3 页，共 5 条')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '上一页' }))
    expect(screen.getByText('条目三')).toBeInTheDocument()
    expect(screen.getByText('第 2 / 3 页，共 5 条')).toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: '每页条数' }),
    ).not.toBeInTheDocument()
  })

  it('supports controlled manualPagination, pageSize selector resetting page to 1, and ellipsis navigation', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    const onPageSizeChange = vi.fn()

    function ServerTableHarness() {
      const [page, setPage] = useState(5)
      const [pageSize, setPageSize] = useState(10)

      const table = useDataTable({
        data: sampleRows.slice(0, 2),
        columns: baseColumns,
        getRowId: (row) => row.id,
        manualPagination: true,
        page,
        pageSize,
        total: 100,
        onPageChange: (nextPage) => {
          onPageChange(nextPage)
          setPage(nextPage)
        },
        onPageSizeChange: (nextSize) => {
          onPageSizeChange(nextSize)
          setPageSize(nextSize)
        },
      })

      return (
        <DataTable table={table}>
          <DataTableContent />
          <DataTablePagination pageSizeOptions={[10, 20, 50]} />
        </DataTable>
      )
    }

    const { container } = render(<ServerTableHarness />)

    expect(screen.getByText('第 5 / 10 页，共 100 条')).toBeInTheDocument()
    expect(
      container.querySelectorAll('[data-slot="pagination-ellipsis"]').length,
    ).toBe(2)

    await user.click(screen.getByRole('button', { name: '下一页' }))
    expect(onPageChange).toHaveBeenLastCalledWith(6)
    expect(screen.getByText('第 6 / 10 页，共 100 条')).toBeInTheDocument()

    const pageSizeTrigger = screen.getByRole('combobox', { name: '每页条数' })
    await user.click(pageSizeTrigger)
    await user.click(await screen.findByRole('option', { name: '20 条/页' }))

    expect(onPageSizeChange).toHaveBeenCalledWith(20)
    expect(onPageChange).toHaveBeenLastCalledWith(1)
    expect(screen.getByText('第 1 / 5 页，共 100 条')).toBeInTheDocument()
  })

  it('renders skeleton rows when loading with no data and preserves rows with aria-busy when loading with existing data', () => {
    function LoadingHarness({
      data,
      isLoading,
    }: {
      data: TestRow[]
      isLoading: boolean
    }) {
      const table = useDataTable({
        data,
        columns: baseColumns,
        getRowId: (row) => row.id,
      })

      return (
        <DataTable table={table} isLoading={isLoading}>
          <DataTableContent skeletonRowCount={3} />
        </DataTable>
      )
    }

    const { container, rerender } = render(
      <LoadingHarness data={[]} isLoading={true} />,
    )

    const skeletonRows = container.querySelectorAll(
      '[data-slot="data-table-skeleton-row"]',
    )
    expect(skeletonRows).toHaveLength(3)
    for (const row of skeletonRows) {
      expect(row.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2)
    }

    rerender(<LoadingHarness data={sampleRows.slice(0, 2)} isLoading={true} />)

    expect(screen.getByText('条目一')).toBeInTheDocument()
    expect(screen.getByText('条目二')).toBeInTheDocument()
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')
  })

  it('renders inline error alert below toolbar with retry button without hiding toolbar', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()

    function ErrorHarness() {
      const table = useDataTable({
        data: [],
        columns: baseColumns,
      })

      return (
        <DataTable table={table} error="请求超时，请重试" onRetry={onRetry}>
          <DataTableToolbar>
            <span>保留的工具栏</span>
          </DataTableToolbar>
          <DataTableContent />
        </DataTable>
      )
    }

    render(<ErrorHarness />)

    expect(screen.getByText('保留的工具栏')).toBeInTheDocument()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('请求超时，请重试')

    await user.click(screen.getByRole('button', { name: '重试' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('distinguishes active-filter empty state from no-data empty state and supports custom empty content', async () => {
    const user = userEvent.setup()
    const onResetFilters = vi.fn()

    function EmptyHarness({
      hasActiveFilters,
      customEmpty,
    }: {
      hasActiveFilters: boolean
      customEmpty?: boolean
    }) {
      const table = useDataTable({
        data: [],
        columns: baseColumns,
      })

      return (
        <DataTable
          table={table}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={onResetFilters}
        >
          <DataTableContent
            empty={
              customEmpty ? (
                <DataTableEmpty>
                  <div>自定义空态</div>
                </DataTableEmpty>
              ) : undefined
            }
          />
        </DataTable>
      )
    }

    const { rerender } = render(<EmptyHarness hasActiveFilters={false} />)
    expect(screen.getByText('暂无数据')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '重置筛选' }),
    ).not.toBeInTheDocument()

    rerender(<EmptyHarness hasActiveFilters={true} />)
    expect(screen.getByText('无匹配结果')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '重置筛选' }))
    expect(onResetFilters).toHaveBeenCalledTimes(1)

    rerender(<EmptyHarness hasActiveFilters={false} customEmpty={true} />)
    expect(screen.getByText('自定义空态')).toBeInTheDocument()
  })

  it('uses getRowId and invokes onRowClick while ignoring interactive elements inside rows', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()

    const interactiveHelper = createDataTableColumnHelper<TestRow>()
    const interactiveColumns = interactiveHelper.columns([
      interactiveHelper.accessor('name', {
        header: '名称',
      }),
      interactiveHelper.display({
        id: 'actions',
        header: '操作',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <button type="button">编辑</button>
            <a href={`#item-${row.id}`}>详情</a>
            <input type="text" aria-label={`备注-${row.id}`} />
            <span role="checkbox" aria-checked="false" tabIndex={0}>
              勾选
            </span>
          </div>
        ),
      }),
    ])

    function InteractiveRowHarness() {
      const table = useDataTable({
        data: sampleRows.slice(0, 1),
        columns: interactiveColumns,
        getRowId: (row) => `row-${row.id}`,
      })

      return (
        <DataTable table={table}>
          <DataTableContent onRowClick={onRowClick} />
        </DataTable>
      )
    }

    render(<InteractiveRowHarness />)

    await user.click(screen.getByRole('button', { name: '编辑' }))
    await user.click(screen.getByRole('link', { name: '详情' }))
    await user.click(screen.getByRole('textbox', { name: '备注-row-1' }))
    await user.click(screen.getByRole('checkbox', { name: '勾选' }))
    expect(onRowClick).not.toHaveBeenCalled()

    await user.click(screen.getByText('条目一'))
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick.mock.calls[0]?.[0]).toEqual(sampleRows[0])
    expect(onRowClick.mock.calls[0]?.[1]?.id).toBe('row-1')
  })
})
