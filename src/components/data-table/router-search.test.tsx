import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { DataTable } from './data-table'
import { DataTableContent } from './data-table-content'
import { DataTableFilterForm } from './data-table-filter-form'
import { DataTablePagination } from './data-table-pagination'
import { DataTableSearchField } from './data-table-search-field'
import { DataTableSelectFilter } from './data-table-select-filter'
import { DataTableToolbar } from './data-table-toolbar'
import {
  createDataTableSearchHelper,
  parsePositivePage,
  useDataTableRouterSearch,
} from './router-search'
import { createDataTableColumnHelper } from './types'
import { useDataTable } from './use-data-table'

interface TestSearch extends Record<string, unknown> {
  search?: string
  roleId?: string
  page?: number
}

const testSearchHelper = createDataTableSearchHelper<TestSearch>({
  parse: (raw) => {
    const search =
      typeof raw.search === 'string' && raw.search.trim().length > 0
        ? raw.search.trim()
        : undefined
    const roleId =
      typeof raw.roleId === 'string' &&
      raw.roleId.trim().length > 0 &&
      raw.roleId !== 'all'
        ? raw.roleId.trim()
        : undefined
    const page = parsePositivePage(raw.page, 1)

    return {
      ...(search ? { search } : {}),
      ...(roleId ? { roleId } : {}),
      ...(page > 1 ? { page } : {}),
    }
  },
})

const filterSchema = z.object({
  search: z.string().trim(),
  roleId: z.string(),
})

interface RowItem {
  id: string
  name: string
}

const columnHelper = createDataTableColumnHelper<RowItem>()
const columns = [
  columnHelper.accessor('name', {
    header: '姓名',
  }),
]

const roleItems = [
  { value: 'all', label: '全部角色' },
  { value: 'admin', label: '管理员' },
  { value: 'member', label: '普通成员' },
]

describe('DataTable router search sync', () => {
  it('syncs filters with URL query params, resets page to 1 on filter change, invalidates on same query, and resets filters', async () => {
    const user = userEvent.setup()
    const loaderSpy = vi.fn()

    const rootRoute = createRootRoute()
    const listRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/',
      validateSearch: (search: Record<string, unknown>) =>
        testSearchHelper.parse(search),
      loaderDeps: ({ search }) => ({
        search: search.search ?? '',
        roleId: search.roleId ?? 'all',
        page: search.page ?? 1,
      }),
      loader: async ({ deps }) => {
        loaderSpy(deps)
        return {
          items: [
            { id: '1', name: `User-${deps.search || 'all'}-p${deps.page}` },
          ],
          total: 25,
        }
      },
    })

    function ListPage() {
      const searchParams = testSearchHelper.parse(useSearch({ strict: false }))
      const navigate = useNavigate()
      const router = useRouter()
      const { items, total } = listRoute.useLoaderData()

      const activeSearch = searchParams.search ?? ''
      const activeRoleId = searchParams.roleId ?? 'all'
      const activePage = searchParams.page ?? 1
      const hasActiveFilters = Boolean(activeSearch) || activeRoleId !== 'all'

      const { isRefreshing, applyFilters, setPage, resetFilters } =
        useDataTableRouterSearch({
          search: searchParams,
          navigate: (options) =>
            navigate({
              to: '/',
              search: (() => options.search) as never,
            }),
          router,
          parse: testSearchHelper.parse,
        })

      const table = useDataTable({
        data: items,
        columns,
        manualPagination: true,
        page: activePage,
        pageSize: 10,
        total,
        onPageChange: (nextPage) => {
          void setPage(nextPage)
        },
      })

      return (
        <DataTable
          table={table}
          isLoading={isRefreshing}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={() => {
            void resetFilters({ search: undefined, roleId: undefined })
          }}
        >
          <DataTableToolbar>
            <DataTableFilterForm
              schema={filterSchema}
              defaultValues={{ search: '', roleId: 'all' }}
              values={{ search: activeSearch, roleId: activeRoleId }}
              onSubmit={async (values) => {
                await applyFilters({
                  search: values.search,
                  roleId: values.roleId,
                })
              }}
            >
              <DataTableSearchField name="search" ariaLabel="搜索用户" />
              <DataTableSelectFilter
                name="roleId"
                ariaLabel="角色筛选"
                items={roleItems}
              />
            </DataTableFilterForm>
          </DataTableToolbar>
          <DataTableContent />
          <DataTablePagination />
        </DataTable>
      )
    }

    const router = createRouter({
      routeTree: rootRoute.addChildren([
        listRoute.update({ component: ListPage }),
      ]),
      history: createMemoryHistory({
        initialEntries: ['/?search=alice&roleId=admin&page=2'],
      }),
    })

    render(<RouterProvider router={router} />)

    expect(await screen.findByText('User-alice-p2')).toBeInTheDocument()
    expect(loaderSpy).toHaveBeenCalledTimes(1)
    expect(loaderSpy).toHaveBeenLastCalledWith({
      search: 'alice',
      roleId: 'admin',
      page: 2,
    })

    const searchInput = screen.getByRole('searchbox', { name: '搜索用户' })
    expect(searchInput).toHaveValue('alice')

    await user.click(screen.getByRole('button', { name: '搜索' }))

    await waitFor(() => {
      expect(router.state.location.search).toEqual({
        search: 'alice',
        roleId: 'admin',
      })
    })
    expect(await screen.findByText('User-alice-p1')).toBeInTheDocument()
    expect(loaderSpy).toHaveBeenCalledTimes(2)
    expect(loaderSpy).toHaveBeenLastCalledWith({
      search: 'alice',
      roleId: 'admin',
      page: 1,
    })

    await user.click(screen.getByRole('button', { name: '搜索' }))

    await waitFor(() => {
      expect(loaderSpy).toHaveBeenCalledTimes(3)
    })
    expect(router.state.location.search).toEqual({
      search: 'alice',
      roleId: 'admin',
    })

    await user.click(screen.getByRole('button', { name: '重置' }))

    await waitFor(() => {
      expect(router.state.location.search).toEqual({})
    })
    expect(await screen.findByText('User-all-p1')).toBeInTheDocument()
    expect(searchInput).toHaveValue('')

    await user.click(screen.getByRole('button', { name: '下一页' }))
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ page: 2 })
    })

    await user.click(screen.getByRole('combobox', { name: '角色筛选' }))
    await user.click(await screen.findByRole('option', { name: '普通成员' }))

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ roleId: 'member' })
    })
  })

  it('provides helper utilities for parsing positive pages and comparing or updating search state', () => {
    expect(parsePositivePage(undefined)).toBe(1)
    expect(parsePositivePage('3')).toBe(3)
    expect(parsePositivePage('0')).toBe(1)
    expect(parsePositivePage(-2)).toBe(1)

    const current: TestSearch = { search: 'alice', page: 3 }
    expect(
      testSearchHelper.withFilterChange(current, { roleId: 'admin' }),
    ).toEqual({
      search: 'alice',
      roleId: 'admin',
    })
    expect(testSearchHelper.withPageChange(current, 4)).toEqual({
      search: 'alice',
      page: 4,
    })
    expect(
      testSearchHelper.isSameSearch(
        { search: ' alice ', page: 1 },
        { search: 'alice' },
      ),
    ).toBe(true)
  })
})
