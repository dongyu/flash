import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { RowSelectionState } from '@tanstack/react-table'
import { describe, expect, it, vi } from 'vitest'

import {
  DataTable,
  DataTableExport,
  createDataTableColumnHelper,
  createSelectionColumn,
  useDataTable,
} from '#/components/data-table'

interface TestRow {
  id: string
  name: string
}

const columnHelper = createDataTableColumnHelper<TestRow>()

const columns = columnHelper.columns([
  createSelectionColumn<TestRow>(),
  columnHelper.accessor('name', {
    header: '名称',
  }),
])

const sampleRows: TestRow[] = [
  { id: 'u1', name: 'Alice' },
  { id: 'u2', name: 'Bob' },
]

function Harness({
  data = sampleRows,
  total = data.length,
  isLoading = false,
  initialRowSelection = {},
  onExport,
  defaultFilename,
}: {
  data?: TestRow[]
  total?: number
  isLoading?: boolean
  initialRowSelection?: RowSelectionState
  onExport: (params: {
    scope: 'all' | 'selected'
    selectedRowIds: string[]
  }) => Promise<Response>
  defaultFilename?: string
}) {
  const table = useDataTable({
    data,
    columns,
    total,
    manualPagination: true,
    getRowId: (row) => row.id,
    initialState: {
      rowSelection: initialRowSelection,
    },
  })

  return (
    <DataTable table={table} isLoading={isLoading}>
      <DataTableExport onExport={onExport} defaultFilename={defaultFilename} />
    </DataTable>
  )
}

describe('DataTableExport', () => {
  it('renders a single disabled button when loading or total is zero, and exports all rows with blob download when enabled', async () => {
    const user = userEvent.setup()
    const onExport = vi.fn(
      async () =>
        new Response('id,name\nu1,Alice', {
          status: 200,
          headers: { 'Content-Type': 'text/csv; charset=utf-8' },
        }),
    )

    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost/export-1')
    const revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    try {
      const { rerender } = render(
        <Harness isLoading onExport={onExport} defaultFilename="users.csv" />,
      )

      const button = screen.getByRole('button', { name: '导出' })
      expect(button).toBeDisabled()

      rerender(
        <Harness
          data={[]}
          total={0}
          isLoading={false}
          onExport={onExport}
          defaultFilename="users.csv"
        />,
      )
      expect(screen.getByRole('button', { name: '导出' })).toBeDisabled()

      rerender(
        <Harness
          data={sampleRows}
          total={2}
          isLoading={false}
          onExport={onExport}
          defaultFilename="users.csv"
        />,
      )
      const enabledButton = screen.getByRole('button', { name: '导出' })
      expect(enabledButton).toBeEnabled()

      await user.click(enabledButton)

      await waitFor(() => {
        expect(onExport).toHaveBeenCalledWith({
          scope: 'all',
          selectedRowIds: [],
        })
      })
      expect(createObjectURLSpy).toHaveBeenCalledTimes(1)
      expect(anchorClickSpy).toHaveBeenCalledTimes(1)
      expect(revokeObjectURLSpy).toHaveBeenCalledWith(
        'blob:http://localhost/export-1',
      )
    } finally {
      createObjectURLSpy.mockRestore()
      revokeObjectURLSpy.mockRestore()
      anchorClickSpy.mockRestore()
    }
  })

  it('renders a dropdown menu with selected and all options when rows are selected', async () => {
    const user = userEvent.setup()
    const onExport = vi.fn(
      async () =>
        new Response('id,name\nu1,Alice', {
          status: 200,
          headers: { 'Content-Type': 'text/csv; charset=utf-8' },
        }),
    )

    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost/export-2')
    const revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    try {
      render(
        <Harness
          initialRowSelection={{ u1: true, u2: true }}
          onExport={onExport}
        />,
      )

      await user.click(screen.getByRole('button', { name: '导出' }))

      const selectedItem = await screen.findByRole('menuitem', {
        name: '导出已选 2 项',
      })
      const allItem = screen.getByRole('menuitem', {
        name: '导出全部匹配数据',
      })
      expect(allItem).toBeInTheDocument()

      await user.click(selectedItem)

      await waitFor(() => {
        expect(onExport).toHaveBeenCalledWith({
          scope: 'selected',
          selectedRowIds: ['u1', 'u2'],
        })
      })

      await user.click(screen.getByRole('button', { name: '导出' }))
      await user.click(
        await screen.findByRole('menuitem', { name: '导出全部匹配数据' }),
      )

      await waitFor(() => {
        expect(onExport).toHaveBeenLastCalledWith({
          scope: 'all',
          selectedRowIds: [],
        })
      })
    } finally {
      createObjectURLSpy.mockRestore()
      revokeObjectURLSpy.mockRestore()
      anchorClickSpy.mockRestore()
    }
  })

  it('parses Content-Disposition filename and prevents duplicate clicks while export is in flight', async () => {
    const user = userEvent.setup()
    let resolveExport: ((response: Response) => void) | undefined
    const onExport = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveExport = resolve
        }),
    )

    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost/export-3')
    const revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})
    let capturedDownload = ''
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedDownload = this.download
      })

    try {
      render(<Harness onExport={onExport} defaultFilename="fallback.csv" />)

      const button = screen.getByRole('button', { name: '导出' })
      await user.click(button)

      const exportingButton = screen.getByRole('button', { name: '导出中...' })
      expect(exportingButton).toBeDisabled()

      await user.click(exportingButton)
      expect(onExport).toHaveBeenCalledTimes(1)

      resolveExport?.(
        new Response('id,name\nu1,Alice', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition':
              "attachment; filename=\"users.csv\"; filename*=UTF-8''%E7%94%A8%E6%88%B7%E5%88%97%E8%A1%A8.csv",
          },
        }),
      )

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: '导出' }),
        ).toBeEnabled()
      })
      expect(capturedDownload).toBe('用户列表.csv')
      expect(revokeObjectURLSpy).toHaveBeenCalledWith(
        'blob:http://localhost/export-3',
      )
    } finally {
      createObjectURLSpy.mockRestore()
      revokeObjectURLSpy.mockRestore()
      anchorClickSpy.mockRestore()
    }
  })

  it('displays parsed JSON or text errors for non-2xx responses and clears error on next successful export', async () => {
    const user = userEvent.setup()
    const onExport = vi
      .fn<
        (params: {
          scope: 'all' | 'selected'
          selectedRowIds: string[]
        }) => Promise<Response>
      >()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: '导出数量超出上限' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response('服务器内部错误', {
          status: 500,
          headers: { 'Content-Type': 'text/plain' },
        }),
      )
      .mockResolvedValueOnce(
        new Response('id,name\nu1,Alice', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="users-export.csv"',
          },
        }),
      )

    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost/export-4')
    const revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})
    let capturedDownload = ''
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedDownload = this.download
      })

    try {
      render(<Harness onExport={onExport} />)

      await user.click(screen.getByRole('button', { name: '导出' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        '导出数量超出上限',
      )

      await user.click(screen.getByRole('button', { name: '导出' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        '服务器内部错误',
      )

      await user.click(screen.getByRole('button', { name: '导出' }))
      await waitFor(() => {
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      })
      expect(capturedDownload).toBe('users-export.csv')
      expect(revokeObjectURLSpy).toHaveBeenCalledWith(
        'blob:http://localhost/export-4',
      )
    } finally {
      createObjectURLSpy.mockRestore()
      revokeObjectURLSpy.mockRestore()
      anchorClickSpy.mockRestore()
    }
  })
})
