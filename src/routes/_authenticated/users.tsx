import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import {
  createFileRoute,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { PlusIcon, SearchIcon, UsersIcon } from 'lucide-react'

import { CreateUserDialog, EditUserDialog } from '#/components/user-form-dialog'
import {
  DeleteUserDialog,
  ResetPasswordDialog,
  ToggleUserStatusDialog,
} from '#/components/user-lifecycle-dialogs'
import { Avatar, AvatarFallback, AvatarImage } from '#/components/ui/avatar'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
import { FieldError } from '#/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#/components/ui/input-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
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

function UsersManagementPage() {
  const { user } = Route.useRouteContext()
  const { initialUsers, roles, loadError: loaderError } = Route.useLoaderData()
  const searchParams = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const isRouterLoading = useRouterState({
    select: (state) => state.isLoading,
  })

  const activeSearch = searchParams.search ?? ''
  const activeRoleId = searchParams.roleId ?? 'all'
  const activePage = searchParams.page ?? 1

  const [usersResult, setUsersResult] = useState<ListUsersResult>(initialUsers)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(loaderError)
  const [togglingUser, setTogglingUser] = useState<UserListItem | null>(null)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserListItem | null>(null)
  const [resetPasswordUser, setResetPasswordUser] =
    useState<UserListItem | null>(null)
  const [deletingUser, setDeletingUser] = useState<UserListItem | null>(null)

  const filterForm = useForm<UsersFilterFormValues>({
    resolver: zodResolver(usersFilterFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      search: activeSearch,
      roleId: activeRoleId,
    },
  })

  useEffect(() => {
    if (loaderError) {
      setLoadError(loaderError)
      return
    }
    setLoadError(null)
    setUsersResult(initialUsers)
  }, [initialUsers, loaderError])

  useEffect(() => {
    filterForm.reset({
      search: activeSearch,
      roleId: activeRoleId,
    })
  }, [activeSearch, activeRoleId, filterForm])

  if (!hasPermission(user, PERMISSIONS.USER_MANAGE)) {
    return (
      <div className="p-8">
        <p role="alert" className="text-sm text-destructive">
          无权访问用户管理页面
        </p>
      </div>
    )
  }

  const isLoading = isRouterLoading || isRefreshing
  const { errors: filterErrors } = filterForm.formState

  const roleSelectItems = [
    { value: 'all', label: '全部角色' },
    ...roles.map((role) => ({
      value: role.id,
      label: role.name,
    })),
  ]

  async function navigateOrRefresh(next: {
    search?: string
    roleId?: string
    page?: number
  }) {
    const nextQuery = parseUsersSearch({
      search: next.search,
      roleId: next.roleId,
      page: next.page,
    })
    const isSameQuery =
      nextQuery.search === searchParams.search &&
      nextQuery.roleId === searchParams.roleId &&
      nextQuery.page === searchParams.page

    if (isSameQuery) {
      setIsRefreshing(true)
      try {
        await router.invalidate()
      } finally {
        setIsRefreshing(false)
      }
      return
    }

    await navigate({
      search: nextQuery,
    })
  }

  async function onSearchSubmit(values: UsersFilterFormValues) {
    await navigateOrRefresh({
      search: values.search,
      roleId: values.roleId,
      page: 1,
    })
  }

  function handleRoleChange(nextRoleId: string) {
    void navigateOrRefresh({
      search: filterForm.getValues('search'),
      roleId: nextRoleId,
      page: 1,
    })
  }

  function handleResetFilters() {
    filterForm.reset({ search: '', roleId: 'all' })
    void navigateOrRefresh({
      search: undefined,
      roleId: 'all',
      page: 1,
    })
  }

  function handlePageChange(nextPage: number) {
    void navigateOrRefresh({
      search: activeSearch,
      roleId: activeRoleId,
      page: nextPage,
    })
  }

  const hasActiveFilters = Boolean(activeSearch) || activeRoleId !== 'all'
  const totalPages = Math.max(1, usersResult.totalPages)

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

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <form
            noValidate
            onSubmit={filterForm.handleSubmit(onSearchSubmit)}
            className="flex flex-1 flex-wrap items-center gap-2"
          >
            <Controller
              control={filterForm.control}
              name="search"
              render={({ field, fieldState }) => (
                <InputGroup className="w-full sm:max-w-xs">
                  <InputGroupAddon>
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    type="search"
                    placeholder="搜索账号、昵称或手机号"
                    aria-label="搜索用户"
                    aria-invalid={!!fieldState.error}
                    aria-describedby={
                      fieldState.error ? 'users-search-error' : undefined
                    }
                    {...field}
                  />
                </InputGroup>
              )}
            />
            <Button type="submit" variant="outline" disabled={isLoading}>
              搜索
            </Button>
            <Controller
              control={filterForm.control}
              name="roleId"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(nextValue) => {
                    const nextRoleId = nextValue ?? 'all'
                    field.onChange(nextRoleId)
                    handleRoleChange(nextRoleId)
                  }}
                  items={roleSelectItems}
                >
                  <SelectTrigger aria-label="角色筛选" className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部角色</SelectItem>
                    {roles.map((role) => (
                      <SelectItem key={role.id} value={role.id}>
                        {role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="ghost"
                disabled={isLoading}
                onClick={handleResetFilters}
              >
                重置
              </Button>
            ) : null}
          </form>
          <FieldError id="users-search-error" errors={[filterErrors.search]} />
        </div>

        {loadError ? (
          <p role="alert" className="text-sm text-destructive">
            {loadError}
          </p>
        ) : null}

        {usersResult.items.length === 0 ? (
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon />
              </EmptyMedia>
              <EmptyTitle>
                {hasActiveFilters ? '未找到匹配的用户' : '暂无用户数据'}
              </EmptyTitle>
              <EmptyDescription>
                {hasActiveFilters
                  ? '请尝试调整搜索关键词或角色筛选条件'
                  : '系统中暂无可展示的用户记录'}
              </EmptyDescription>
            </EmptyHeader>
            {hasActiveFilters ? (
              <EmptyContent>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetFilters}
                >
                  重置筛选
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>头像</TableHead>
                  <TableHead>账号</TableHead>
                  <TableHead>昵称</TableHead>
                  <TableHead>手机</TableHead>
                  <TableHead>角色</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>创建时间</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usersResult.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Avatar size="sm">
                        <AvatarImage
                          src={item.image ?? undefined}
                          alt={item.name}
                        />
                        <AvatarFallback>
                          {getUserInitials(item.name, item.username)}
                        </AvatarFallback>
                      </Avatar>
                    </TableCell>
                    <TableCell className="font-medium">
                      {item.username ?? '—'}
                    </TableCell>
                    <TableCell>{item.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.phone ?? '—'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.role?.code === 'admin' ? 'default' : 'secondary'
                        }
                      >
                        {item.role?.name ?? '未分配'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.status === 'active' ? 'outline' : 'destructive'
                        }
                      >
                        {item.status === 'active' ? '正常' : '已禁用'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatCreatedAt(item.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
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
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex flex-col items-center justify-between gap-2 border-t pt-4 sm:flex-row">
              <p className="text-sm text-muted-foreground">
                第 {usersResult.page} / {totalPages} 页，共 {usersResult.total}{' '}
                条
              </p>
              <nav aria-label="pagination" className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isLoading || usersResult.page <= 1}
                  onClick={() => handlePageChange(usersResult.page - 1)}
                >
                  上一页
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    isLoading || usersResult.page >= usersResult.totalPages
                  }
                  onClick={() => handlePageChange(usersResult.page + 1)}
                >
                  下一页
                </Button>
              </nav>
            </div>
          </>
        )}
      </div>

      <CreateUserDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        roles={roles}
        onSuccess={() =>
          navigateOrRefresh({
            search: activeSearch,
            roleId: activeRoleId,
            page: 1,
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
        onSuccess={() =>
          navigateOrRefresh({
            search: activeSearch,
            roleId: activeRoleId,
            page: activePage,
          })
        }
      />

      <ResetPasswordDialog
        user={resetPasswordUser}
        open={resetPasswordUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setResetPasswordUser(null)
          }
        }}
        onSuccess={() =>
          navigateOrRefresh({
            search: activeSearch,
            roleId: activeRoleId,
            page: activePage,
          })
        }
      />

      <ToggleUserStatusDialog
        user={togglingUser}
        open={togglingUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTogglingUser(null)
          }
        }}
        onSuccess={() =>
          navigateOrRefresh({
            search: activeSearch,
            roleId: activeRoleId,
            page: activePage,
          })
        }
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
            usersResult.items.length <= 1 && activePage > 1
              ? activePage - 1
              : activePage
          return navigateOrRefresh({
            search: activeSearch,
            roleId: activeRoleId,
            page: nextPage,
          })
        }}
      />
    </div>
  )
}
