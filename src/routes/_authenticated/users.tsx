import { useMemo, useState } from 'react'
import {
  createFileRoute,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { PlusIcon, UsersIcon } from 'lucide-react'

import {
  DataTable,
  DataTableContent,
  DataTableEmpty,
  DataTableExport,
  DataTableFilterForm,
  DataTablePagination,
  DataTableSearchField,
  DataTableSelectFilter,
  DataTableToolbar,
  DataTableViewOptions,
  createDataTableColumnHelper,
  createSelectionColumn,
  useDataTable,
  useDataTableRouterSearch,
} from '#/components/data-table'
import { CreateUserDialog, EditUserDialog } from '#/components/user-form-dialog'
import {
  DeleteUserDialog,
  ResetPasswordDialog,
  ToggleUserStatusDialog,
} from '#/components/user-lifecycle-dialogs'
import { Avatar, AvatarFallback, AvatarImage } from '#/components/ui/avatar'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'
import type { PermissionSubject } from '#/lib/permissions'
import { listAvailableRolesFn, listUsersFn } from '#/lib/user-management'
import type { ListUsersResult, UserListItem } from '#/lib/user-management'
import { DEFAULT_USER_PAGE_SIZE } from '#/lib/user-management-service'
import {
  getUserInitials,
  parseUsersSearch,
  usersFilterFormSchema,
} from '#/lib/user-validation'
import type {
  UsersFilterFormValues,
  UsersSearchParams,
} from '#/lib/user-validation'

export interface UsersLoaderDeps {
  search?: string
  roleId?: string
  page: number
}

export function ensureUsersManageAccess(user: PermissionSubject) {
  if (!hasPermission(user, PERMISSIONS.USER_MANAGE)) {
    throw redirect({ to: '/', replace: true })
  }
}

export function getUsersLoaderDeps({
  search,
}: {
  search: UsersSearchParams
}): UsersLoaderDeps {
  return {
    search: search.search,
    roleId: search.roleId,
    page: search.page ?? 1,
  }
}

export async function loadUsersRouteData(deps: UsersLoaderDeps = { page: 1 }) {
  const [usersOutcome, roles] = await Promise.all([
    listUsersFn({
      data: {
        search: deps.search,
        roleId: deps.roleId,
        page: deps.page,
        pageSize: DEFAULT_USER_PAGE_SIZE,
      },
    })
      .then((data) => ({ data, error: null as string | null }))
      .catch(() => ({
        data: {
          items: [],
          total: 0,
          page: deps.page,
          pageSize: DEFAULT_USER_PAGE_SIZE,
          totalPages: 0,
        } satisfies ListUsersResult,
        error: '加载用户列表失败，请稍后重试',
      })),
    listAvailableRolesFn(),
  ])
  return {
    initialUsers: usersOutcome.data,
    roles,
    loadError: usersOutcome.error,
  }
}

export const Route = createFileRoute('/_authenticated/users')({
  staticData: {
    breadcrumb: '用户管理',
  },
  validateSearch: (search: Record<string, unknown>): UsersSearchParams =>
    parseUsersSearch(search),
  loaderDeps: getUsersLoaderDeps,
  beforeLoad: ({ context }) => {
    ensureUsersManageAccess(context.user)
  },
  loader: ({ deps }) => loadUsersRouteData(deps),
  component: UsersManagementPage,
})

const createdAtFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatCreatedAt(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return createdAtFormatter.format(date)
}

const columnHelper = createDataTableColumnHelper<UserListItem>()

function UsersManagementPage() {
  const { user } = Route.useRouteContext()
  const { initialUsers, roles, loadError } = Route.useLoaderData()
  const searchParams = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const isRouterLoading = useRouterState({
    select: (state) => state.isLoading,
  })

  const [togglingUser, setTogglingUser] = useState<UserListItem | null>(null)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserListItem | null>(null)
  const [resetPasswordUser, setResetPasswordUser] =
    useState<UserListItem | null>(null)
  const [deletingUser, setDeletingUser] = useState<UserListItem | null>(null)

  const {
    isRefreshing,
    navigateOrRefresh,
    applyFilters,
    setPage,
    resetFilters,
  } = useDataTableRouterSearch<UsersSearchParams>({
    search: searchParams,
    navigate,
    router,
    parse: parseUsersSearch,
  })

  const activeSearch = searchParams.search ?? ''
  const activeRoleId = searchParams.roleId ?? 'all'
  const activePage = searchParams.page ?? 1
  const hasActiveFilters = Boolean(activeSearch) || activeRoleId !== 'all'
  const isLoading = isRouterLoading || isRefreshing

  const roleSelectItems = useMemo(
    () => [
      { value: 'all', label: '全部角色' },
      ...roles.map((role) => ({
        value: role.id,
        label: role.name,
      })),
    ],
    [roles],
  )

  const columns = useMemo(
    () => [
      createSelectionColumn<UserListItem>(),
      columnHelper.display({
        id: 'avatar',
        header: '头像',
        meta: { label: '头像' },
        cell: ({ row }) => {
          const item = row.original
          return (
            <Avatar size="sm">
              <AvatarImage src={item.image ?? undefined} alt={item.name} />
              <AvatarFallback>
                {getUserInitials(item.name, item.username)}
              </AvatarFallback>
            </Avatar>
          )
        },
      }),
      columnHelper.accessor('username', {
        header: '账号',
        meta: { label: '账号', cellClassName: 'font-medium' },
        cell: ({ getValue }) => getValue() ?? '—',
      }),
      columnHelper.accessor('name', {
        header: '昵称',
        meta: { label: '昵称' },
      }),
      columnHelper.accessor('phone', {
        header: '手机',
        meta: { label: '手机', cellClassName: 'text-muted-foreground' },
        cell: ({ getValue }) => getValue() ?? '—',
      }),
      columnHelper.accessor((row) => row.role?.name ?? '未分配', {
        id: 'role',
        header: '角色',
        meta: { label: '角色' },
        cell: ({ row }) => {
          const item = row.original
          return (
            <Badge
              variant={item.role?.code === 'admin' ? 'default' : 'secondary'}
            >
              {item.role?.name ?? '未分配'}
            </Badge>
          )
        },
      }),
      columnHelper.accessor('status', {
        header: '状态',
        meta: { label: '状态' },
        cell: ({ getValue }) => {
          const status = getValue()
          return (
            <Badge variant={status === 'active' ? 'outline' : 'destructive'}>
              {status === 'active' ? '正常' : '已禁用'}
            </Badge>
          )
        },
      }),
      columnHelper.accessor('createdAt', {
        header: '创建时间',
        meta: { label: '创建时间', cellClassName: 'text-muted-foreground' },
        cell: ({ getValue }) => formatCreatedAt(getValue()),
      }),
      columnHelper.display({
        id: 'actions',
        header: '操作',
        enableHiding: false,
        meta: { label: '操作', align: 'right' },
        cell: ({ row }) => {
          const item = row.original
          return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingUser(item)}
              >
                编辑
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setResetPasswordUser(item)}
              >
                重置密码
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTogglingUser(item)}
              >
                {item.status === 'active' ? '禁用' : '启用'}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeletingUser(item)}
              >
                删除
              </Button>
            </div>
          )
        },
      }),
    ],
    [],
  )

  const table = useDataTable({
    data: initialUsers.items,
    columns,
    getRowId: (row) => row.id,
    manualPagination: true,
    page: initialUsers.page,
    pageSize: initialUsers.pageSize,
    total: initialUsers.total,
    onPageChange: (nextPage) => {
      void setPage(nextPage)
    },
  })

  if (!hasPermission(user, PERMISSIONS.USER_MANAGE)) {
    return (
      <div className="p-8">
        <p role="alert" className="text-sm text-destructive">
          无权访问用户管理页面
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">用户管理</h1>
          <p className="text-sm text-muted-foreground">
            查看与管理系统账号、角色与启用状态
          </p>
        </div>
        <Button type="button" onClick={() => setCreateDialogOpen(true)}>
          <PlusIcon aria-hidden="true" />
          新建用户
        </Button>
      </div>

      <DataTable
        table={table}
        isLoading={isLoading}
        error={loadError}
        onRetry={() => void navigateOrRefresh(searchParams)}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => void resetFilters()}
      >
        <DataTableToolbar>
          <DataTableFilterForm<UsersFilterFormValues>
            schema={usersFilterFormSchema}
            defaultValues={{ search: '', roleId: 'all' }}
            values={{ search: activeSearch, roleId: activeRoleId }}
            onSubmit={(values) =>
              applyFilters({
                search: values.search,
                roleId: values.roleId,
              })
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <DataTableExport
                  defaultFilename="users.csv"
                  onExport={({ scope, selectedRowIds }) =>
                    fetch('/api/users/export', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        search: activeSearch || undefined,
                        roleId:
                          activeRoleId !== 'all' ? activeRoleId : undefined,
                        selectedIds:
                          scope === 'selected' ? selectedRowIds : undefined,
                      }),
                    })
                  }
                />
                <DataTableViewOptions />
              </div>
            }
          >
            <DataTableSearchField<UsersFilterFormValues>
              name="search"
              placeholder="搜索账号、昵称或手机号"
              ariaLabel="搜索用户"
            />
            <DataTableSelectFilter<UsersFilterFormValues>
              name="roleId"
              items={roleSelectItems}
              ariaLabel="角色筛选"
              defaultValue="all"
            />
          </DataTableFilterForm>
        </DataTableToolbar>

        <DataTableContent
          empty={
            <DataTableEmpty
              className="py-12"
              icon={<UsersIcon />}
              title={hasActiveFilters ? '未找到匹配的用户' : '暂无用户数据'}
              description={
                hasActiveFilters
                  ? '请尝试调整搜索关键词或角色筛选条件'
                  : '系统中暂无可展示的用户记录'
              }
            />
          }
        />

        {initialUsers.items.length > 0 ? <DataTablePagination /> : null}
      </DataTable>

      <CreateUserDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        roles={roles}
        onSuccess={() =>
          applyFilters({
            search: activeSearch,
            roleId: activeRoleId,
          })
        }
      />

      <EditUserDialog
        user={editingUser}
        open={editingUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditingUser(null)
          }
        }}
        roles={roles}
        onSuccess={() => navigateOrRefresh(searchParams)}
      />

      <ResetPasswordDialog
        user={resetPasswordUser}
        open={resetPasswordUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setResetPasswordUser(null)
          }
        }}
        onSuccess={() => navigateOrRefresh(searchParams)}
      />

      <ToggleUserStatusDialog
        user={togglingUser}
        open={togglingUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTogglingUser(null)
          }
        }}
        onSuccess={() => navigateOrRefresh(searchParams)}
      />

      <DeleteUserDialog
        user={deletingUser}
        open={deletingUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingUser(null)
          }
        }}
        onSuccess={() => {
          const nextPage =
            initialUsers.items.length <= 1 && activePage > 1
              ? activePage - 1
              : activePage
          return setPage(nextPage)
        }}
      />
    </div>
  )
}
