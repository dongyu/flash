import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SortingState } from '@tanstack/react-table'
import { describe, expect, it, vi } from 'vitest'

import {
  DataTable,
  DataTableBatchActions,
  DataTableColumnHeader,
  DataTableContent,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  createDataTableColumnHelper,
  createSelectionColumn,
  useDataTable,
} from '#/components/data-table'

interface TestRow {
  id: string
  name: string
  score: number
}

const columnHelper = createDataTableColumnHelper<TestRow>()

const sampleRows: TestRow[] = [
  { id: '1', name: 'Charlie', score: 30 },
  { id: '2', name: 'Alice', score: 10 },
  { id: '3', name: 'Bob', score: 20 },
]

describe('DataTableColumnHeader', () => {
  it('renders plain title for non-sortable columns and cycles asc -> desc -> none for client-side sortable columns', async () => {
    const user = userEvent.setup()

    const columns = columnHelper.columns([
      columnHelper.accessor('name', {
        enableSorting: false,
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="名称" />
        ),
        meta: { label: '名称' },
      }),
      columnHelper.accessor('score', {
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="分数" />
        ),
        meta: { label: '分数', align: 'right' },
      }),
    ])

    function Harness() {
      const table = useDataTable({
        data: sampleRows,
        columns,
        getRowId: (row) => row.id,
      })
      return (
        <DataTable table={table}>
          <DataTableContent />
        </DataTable>
      )
    }

    render(<Harness />)

    expect(
      screen.queryByRole('button', { name: /名称/ }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('名称')).toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: '名称' }),
    ).not.toHaveAttribute('aria-sort')

    const scoreHeader = screen.getByRole('columnheader', { name: /分数/ })
    const scoreButton = screen.getByRole('button', {
      name: '按分数排序（当前：未排序）',
    })
    expect(scoreHeader).toHaveAttribute('aria-sort', 'none')
    expect(scoreButton).toHaveAttribute('data-sort', 'none')

    const getRowNames = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[0].textContent)

    expect(getRowNames()).toEqual(['Charlie', 'Alice', 'Bob'])

    await user.click(scoreButton)
    expect(scoreHeader).toHaveAttribute('aria-sort', 'descending')
    expect(scoreButton).toHaveAttribute(
      'aria-label',
      '按分数排序（当前：降序）',
    )
    expect(scoreButton).toHaveAttribute('data-sort', 'desc')
    expect(getRowNames()).toEqual(['Charlie', 'Bob', 'Alice'])

    await user.click(scoreButton)
    expect(scoreHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(scoreButton).toHaveAttribute(
      'aria-label',
      '按分数排序（当前：升序）',
    )
    expect(scoreButton).toHaveAttribute('data-sort', 'asc')
    expect(getRowNames()).toEqual(['Alice', 'Bob', 'Charlie'])

    await user.click(scoreButton)
    expect(scoreHeader).toHaveAttribute('aria-sort', 'none')
    expect(scoreButton).toHaveAttribute(
      'aria-label',
      '按分数排序（当前：未排序）',
    )
    expect(scoreButton).toHaveAttribute('data-sort', 'none')
    expect(getRowNames()).toEqual(['Charlie', 'Alice', 'Bob'])
  })

  it('supports controlled manualSorting without reordering client rows', async () => {
    const user = userEvent.setup()
    const onSortingChange = vi.fn()

    const columns = columnHelper.columns([
      columnHelper.accessor('name', {
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="名称" />
        ),
      }),
      columnHelper.accessor('score', {
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="分数" />
        ),
      }),
    ])

    function ManualSortingHarness() {
      const [sorting, setSorting] = useState<SortingState>([])
      const table = useDataTable({
        data: sampleRows,
        columns,
        getRowId: (row) => row.id,
        manualSorting: true,
        sorting,
        onSortingChange: (updater) => {
          const next =
            typeof updater === 'function' ? updater(sorting) : updater
          setSorting(next)
          onSortingChange(next)
        },
      })
      return (
        <DataTable table={table}>
          <DataTableContent />
        </DataTable>
      )
    }

    render(<ManualSortingHarness />)

    const scoreHeader = screen.getByRole('columnheader', { name: /分数/ })
    const scoreButton = screen.getByRole('button', {
      name: '按分数排序（当前：未排序）',
    })
    expect(scoreHeader).toHaveAttribute('aria-sort', 'none')
    await user.click(scoreButton)

    expect(onSortingChange).toHaveBeenLastCalledWith([
      { id: 'score', desc: true },
    ])
    expect(scoreHeader).toHaveAttribute('aria-sort', 'descending')
    expect(scoreButton).toHaveAttribute(
      'aria-label',
      '按分数排序（当前：降序）',
    )
    expect(scoreButton).toHaveAttribute('data-sort', 'desc')

    const rowNames = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0].textContent)
    expect(rowNames).toEqual(['Charlie', 'Alice', 'Bob'])
  })
})

describe('DataTableViewOptions', () => {
  it('lists hideable columns using ColumnMeta.label with column.id fallback, skips non-hideable columns, and toggles column visibility', async () => {
    const user = userEvent.setup()

    interface ViewRow {
      id: string
      name: string
      score: number
      role: string
    }

    const viewHelper = createDataTableColumnHelper<ViewRow>()
    const columns = viewHelper.columns([
      viewHelper.accessor('name', {
        header: '名称',
        enableHiding: false,
        meta: { label: '名称' },
      }),
      viewHelper.accessor('score', {
        header: '分数',
        meta: { label: '分数' },
      }),
      viewHelper.accessor('role', {
        header: '角色',
      }),
    ])

    const rows: ViewRow[] = [
      { id: '1', name: 'Alice', score: 10, role: 'Admin' },
    ]

    function Harness() {
      const table = useDataTable({
        data: rows,
        columns,
        getRowId: (row) => row.id,
      })
      return (
        <DataTable table={table}>
          <DataTableToolbar>
            <DataTableViewOptions />
          </DataTableToolbar>
          <DataTableContent />
        </DataTable>
      )
    }

    render(<Harness />)

    expect(
      screen.getByRole('columnheader', { name: '分数' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: '角色' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '列设置' }))

    expect(
      screen.queryByRole('menuitemcheckbox', { name: '名称' }),
    ).not.toBeInTheDocument()

    const scoreItem = await screen.findByRole('menuitemcheckbox', {
      name: '分数',
    })
    const roleItem = screen.getByRole('menuitemcheckbox', { name: 'role' })
    expect(scoreItem).toBeChecked()
    expect(roleItem).toBeChecked()

    await user.click(scoreItem)
    expect(
      screen.queryByRole('columnheader', { name: '分数' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('10')).not.toBeInTheDocument()

    await user.click(screen.getByRole('menuitemcheckbox', { name: '分数' }))
    expect(
      screen.getByRole('columnheader', { name: '分数' }),
    ).toBeInTheDocument()
    expect(screen.getByText('10')).toBeInTheDocument()
  })
})

describe('createSelectionColumn', () => {
  it('disables sorting and hiding, provides Chinese aria-labels, and syncs select-all / indeterminate header state', async () => {
    const user = userEvent.setup()

    const selectionColumn = createSelectionColumn<TestRow>()
    expect(selectionColumn.enableSorting).toBe(false)
    expect(selectionColumn.enableHiding).toBe(false)

    const columns = [
      selectionColumn,
      ...columnHelper.columns([
        columnHelper.accessor('name', {
          header: '名称',
          meta: { label: '名称' },
        }),
      ]),
    ]

    function Harness() {
      const table = useDataTable({
        data: sampleRows.slice(0, 2),
        columns,
        getRowId: (row) => row.id,
      })
      return (
        <DataTable table={table}>
          <DataTableToolbar>
            <DataTableViewOptions />
          </DataTableToolbar>
          <DataTableContent />
        </DataTable>
      )
    }

    render(<Harness />)

    await user.click(screen.getByRole('button', { name: '列设置' }))
    expect(await screen.findAllByRole('menuitemcheckbox')).toHaveLength(1)
    await user.keyboard('{Escape}')

    const selectAll = screen.getByRole('checkbox', { name: '全选当前页' })
    const row1Checkbox = screen.getByRole('checkbox', { name: '选择第 1 行' })
    const row2Checkbox = screen.getByRole('checkbox', { name: '选择第 2 行' })

    expect(selectAll).toHaveAttribute('aria-checked', 'false')

    await user.click(row1Checkbox)
    expect(row1Checkbox).toHaveAttribute('aria-checked', 'true')
    expect(selectAll).toHaveAttribute('aria-checked', 'mixed')

    await user.click(row2Checkbox)
    expect(selectAll).toHaveAttribute('aria-checked', 'true')

    await user.click(selectAll)
    expect(row1Checkbox).toHaveAttribute('aria-checked', 'false')
    expect(row2Checkbox).toHaveAttribute('aria-checked', 'false')
    expect(selectAll).toHaveAttribute('aria-checked', 'false')

    await user.click(selectAll)
    expect(row1Checkbox).toHaveAttribute('aria-checked', 'true')
    expect(row2Checkbox).toHaveAttribute('aria-checked', 'true')
    expect(selectAll).toHaveAttribute('aria-checked', 'true')
  })
})

describe('DataTableBatchActions and cross-page row selection', () => {
  it('preserves row selection by getRowId across pagination and sorting, renders batch actions and pagination selected count, and clears selection', async () => {
    const user = userEvent.setup()
    const onBatchDelete = vi.fn()

    const paginatedRows: TestRow[] = [
      { id: 'u-1', name: 'Alice', score: 10 },
      { id: 'u-2', name: 'Bob', score: 20 },
      { id: 'u-3', name: 'Charlie', score: 30 },
      { id: 'u-4', name: 'David', score: 40 },
    ]

    const columns = [
      createSelectionColumn<TestRow>(),
      ...columnHelper.columns([
        columnHelper.accessor('name', {
          header: ({ column }) => (
            <DataTableColumnHeader column={column} title="名称" />
          ),
          meta: { label: '名称' },
        }),
        columnHelper.accessor('score', {
          header: ({ column }) => (
            <DataTableColumnHeader column={column} title="分数" />
          ),
          meta: { label: '分数', align: 'right' },
        }),
      ]),
    ]

    function Harness() {
      const table = useDataTable({
        data: paginatedRows,
        columns,
        getRowId: (row) => row.id,
        defaultPageSize: 2,
      })
      return (
        <DataTable table={table}>
          <DataTableToolbar>
            <DataTableBatchActions>
              {({ selectedRowIds, clearSelection }) => (
                <button
                  type="button"
                  onClick={() => {
                    onBatchDelete(selectedRowIds)
                    clearSelection()
                  }}
                >
                  批量删除
                </button>
              )}
            </DataTableBatchActions>
          </DataTableToolbar>
          <DataTableContent />
          <DataTablePagination />
        </DataTable>
      )
    }

    render(<Harness />)

    expect(screen.queryByText(/已选/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '批量删除' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: '选择第 1 行' }))
    expect(screen.getAllByText('已选 1 项')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: '下一页' }))
    expect(screen.getByText('Charlie')).toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', { name: '全选当前页' }),
    ).toHaveAttribute('aria-checked', 'false')

    await user.click(screen.getByRole('checkbox', { name: '选择第 4 行' }))
    expect(screen.getAllByText('已选 2 项')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: '上一页' }))
    expect(
      screen.getByRole('checkbox', { name: '选择第 1 行' }),
    ).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('button', { name: /分数/ }))
    expect(screen.getByText('David')).toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', { name: '选择第 4 行' }),
    ).toHaveAttribute('aria-checked', 'true')
    expect(screen.getAllByText('已选 2 项')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: '清空选择' }))
    expect(screen.queryByText(/已选/)).not.toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', { name: '选择第 4 行' }),
    ).toHaveAttribute('aria-checked', 'false')

    await user.click(screen.getByRole('checkbox', { name: '选择第 4 行' }))
    await user.click(screen.getByRole('button', { name: '批量删除' }))
    expect(onBatchDelete).toHaveBeenCalledWith(['u-4'])
    expect(screen.queryByText(/已选/)).not.toBeInTheDocument()
  })

  it('tracks cross-page selected count accurately under manualPagination when previous page rows are unloaded', async () => {
    const user = userEvent.setup()

    const page1: TestRow[] = [
      { id: 'srv-1', name: 'Server 1', score: 10 },
      { id: 'srv-2', name: 'Server 2', score: 20 },
    ]
    const page2: TestRow[] = [
      { id: 'srv-3', name: 'Server 3', score: 30 },
      { id: 'srv-4', name: 'Server 4', score: 40 },
    ]

    const columns = [
      createSelectionColumn<TestRow>(),
      ...columnHelper.columns([
        columnHelper.accessor('name', { header: '名称' }),
      ]),
    ]

    function ServerHarness() {
      const [page, setPage] = useState(1)
      const table = useDataTable({
        data: page === 1 ? page1 : page2,
        columns,
        getRowId: (row) => row.id,
        manualPagination: true,
        page,
        pageSize: 2,
        total: 4,
        onPageChange: setPage,
      })

      return (
        <DataTable table={table}>
          <DataTableToolbar>
            <DataTableBatchActions>
              <span>批量操作</span>
            </DataTableBatchActions>
          </DataTableToolbar>
          <DataTableContent />
          <DataTablePagination />
        </DataTable>
      )
    }

    render(<ServerHarness />)

    await user.click(screen.getByRole('checkbox', { name: '选择第 1 行' }))
    expect(screen.getAllByText('已选 1 项')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: '下一页' }))
    expect(screen.getByText('Server 3')).toBeInTheDocument()
    expect(screen.getAllByText('已选 1 项')).toHaveLength(2)

    await user.click(screen.getByRole('checkbox', { name: '选择第 1 行' }))
    expect(screen.getAllByText('已选 2 项')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: '清空选择' }))
    expect(screen.queryByText(/已选/)).not.toBeInTheDocument()
  })
})
