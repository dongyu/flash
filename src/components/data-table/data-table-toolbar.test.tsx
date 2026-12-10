import { useState } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { DataTableFilterForm } from './data-table-filter-form'
import { DataTableSearchField } from './data-table-search-field'
import { DataTableSelectFilter } from './data-table-select-filter'
import { DataTableToolbar } from './data-table-toolbar'

const searchSchema = z.object({
  search: z.string().trim().max(10, '搜索关键词不能超过 10 个字符'),
})

describe('DataTableFilterForm and toolbar primitives', () => {
  it('submits valid search input, blocks invalid Zod input with error message, and resets active filters', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    const onReset = vi.fn()

    function Harness() {
      const [activeSearch, setActiveSearch] = useState('')

      return (
        <DataTableToolbar>
          <DataTableFilterForm
            schema={searchSchema}
            defaultValues={{ search: '' }}
            values={{ search: activeSearch }}
            hasActiveFilters={Boolean(activeSearch)}
            onSubmit={(values) => {
              onSubmit(values)
              setActiveSearch(values.search)
            }}
            onReset={() => {
              onReset()
              setActiveSearch('')
            }}
          >
            <DataTableSearchField
              name="search"
              placeholder="搜索账号或昵称"
              ariaLabel="搜索用户"
            />
          </DataTableFilterForm>
        </DataTableToolbar>
      )
    }

    render(<Harness />)

    expect(
      screen.queryByRole('button', { name: '重置' }),
    ).not.toBeInTheDocument()

    const input = screen.getByRole('searchbox', { name: '搜索用户' })
    await user.type(input, '12345678901')
    await user.click(screen.getByRole('button', { name: '搜索' }))

    expect(
      await screen.findByText('搜索关键词不能超过 10 个字符'),
    ).toBeInTheDocument()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(onSubmit).not.toHaveBeenCalled()

    await user.clear(input)
    await user.type(input, 'alice')
    await user.click(screen.getByRole('button', { name: '搜索' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ search: 'alice' })
    })
    expect(
      screen.queryByText('搜索关键词不能超过 10 个字符'),
    ).not.toBeInTheDocument()

    const resetButton = screen.getByRole('button', { name: '重置' })
    await user.click(resetButton)

    expect(onReset).toHaveBeenCalledTimes(1)
    expect(input).toHaveValue('')
    expect(
      screen.queryByRole('button', { name: '重置' }),
    ).not.toBeInTheDocument()
  })

  it('clears the search value with the clear button and submits immediately', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => {})

    render(
      <DataTableToolbar>
        <DataTableFilterForm
          schema={searchSchema}
          defaultValues={{ search: '' }}
          onSubmit={onSubmit}
        >
          <DataTableSearchField name="search" ariaLabel="搜索用户" />
        </DataTableFilterForm>
      </DataTableToolbar>,
    )

    const input = screen.getByRole('searchbox', { name: '搜索用户' })
    expect(
      screen.queryByRole('button', { name: '清空搜索' }),
    ).not.toBeInTheDocument()

    await user.type(input, 'alice')
    await user.click(screen.getByRole('button', { name: '搜索' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenLastCalledWith({ search: 'alice' })
    })

    const clearButton = screen.getByRole('button', { name: '清空搜索' })
    await user.click(clearButton)

    await waitFor(() => {
      expect(onSubmit).toHaveBeenLastCalledWith({ search: '' })
    })
    expect(input).toHaveValue('')
    await waitFor(() => {
      expect(input).toHaveFocus()
    })
    expect(
      screen.queryByRole('button', { name: '清空搜索' }),
    ).not.toBeInTheDocument()
  })

  it('supports debounce mode with configurable debounceMs and validates before submitting', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    render(
      <DataTableToolbar>
        <DataTableFilterForm
          schema={searchSchema}
          defaultValues={{ search: '' }}
          onSubmit={onSubmit}
        >
          <DataTableSearchField
            name="search"
            ariaLabel="防抖搜索"
            trigger="debounce"
            debounceMs={80}
          />
        </DataTableFilterForm>
      </DataTableToolbar>,
    )

    expect(
      screen.queryByRole('button', { name: '搜索' }),
    ).not.toBeInTheDocument()

    const input = screen.getByRole('searchbox', { name: '防抖搜索' })
    await user.type(input, 'bob')

    expect(onSubmit).not.toHaveBeenCalled()

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1)
      expect(onSubmit).toHaveBeenCalledWith({ search: 'bob' })
    })

    await user.clear(input)
    await user.type(input, '12345678901')

    expect(
      await screen.findByText('搜索关键词不能超过 10 个字符'),
    ).toBeInTheDocument()
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('supports DataTableSelectFilter with Base UI items, custom filter controls, and right-side actions', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    const filterSchema = z.object({
      search: z.string(),
      roleId: z.string(),
      onlyActive: z.boolean(),
    })

    const roleItems = [
      { value: 'all', label: '全部角色' },
      { value: 'admin', label: '管理员' },
      { value: 'member', label: '普通成员' },
    ]

    render(
      <DataTableToolbar>
        <DataTableFilterForm
          schema={filterSchema}
          defaultValues={{ search: '', roleId: 'all', onlyActive: false }}
          onSubmit={onSubmit}
          actions={<button type="button">新建用户</button>}
        >
          {(form) => (
            <>
              <DataTableSearchField name="search" ariaLabel="搜索用户" />
              <DataTableSelectFilter
                name="roleId"
                ariaLabel="角色筛选"
                items={roleItems}
              />
              <label className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={form.watch('onlyActive')}
                  onChange={(event) => {
                    form.setValue('onlyActive', event.target.checked)
                  }}
                />
                仅看启用
              </label>
            </>
          )}
        </DataTableFilterForm>
      </DataTableToolbar>,
    )

    expect(screen.getByRole('button', { name: '新建用户' })).toBeInTheDocument()

    const selectTrigger = screen.getByRole('combobox', { name: '角色筛选' })
    expect(selectTrigger).toHaveTextContent('全部角色')

    await user.click(selectTrigger)
    await user.click(await screen.findByRole('option', { name: '管理员' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        search: '',
        roleId: 'admin',
        onlyActive: false,
      })
    })
    expect(selectTrigger).toHaveTextContent('管理员')

    await user.click(screen.getByRole('checkbox', { name: '仅看启用' }))
    await user.click(screen.getByRole('button', { name: '搜索' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenLastCalledWith({
        search: '',
        roleId: 'admin',
        onlyActive: true,
      })
    })
  })
})
