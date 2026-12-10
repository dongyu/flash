import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { AlertCircleIcon, PlusIcon, SearchIcon, UsersIcon } from 'lucide-react'

import {
  CreateUserDialog,
  EditUserDialog,
  getErrorMessage,
} from '#/components/user-form-dialog'
import {
  DeleteUserDialog,
  ResetPasswordDialog,
} from '#/components/user-lifecycle-dialogs'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Avatar, AvatarFallback, AvatarImage } from '#/components/ui/avatar'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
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
import {
  listAvailableRolesFn,
  listUsersFn,
  setUserStatusFn,
} from '#/lib/user-management'
import type { ListUsersResult, UserListItem } from '#/lib/user-management'
import { DEFAULT_USER_PAGE_SIZE } from '#/lib/user-management-service'
import { getUserInitials } from '#/lib/user-validation'

export function ensureUsersManageAccess(user: PermissionSubject) {
  if (!hasPermission(user, PERMISSIONS.USER_MANAGE)) {
    throw redirect({ to: '/', replace: true })
  }
}

export async function loadUsersRouteData() {
  const [initialUsers, roles] = await Promise.all([
    listUsersFn({ data: { page: 1, pageSize: DEFAULT_USER_PAGE_SIZE } }),
    listAvailableRolesFn(),
  ])
  return { initialUsers, roles }
}

export const Route = createFileRoute('/_authenticated/settings/users')({
  staticData: {
    breadcrumb: [{ label: '设置' }, { label: '用户管理' }],
  },
  beforeLoad: ({ context }) => {
    ensureUsersManageAccess(context.user)
  },
  loader: () => loadUsersRouteData(),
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
  const { initialUsers, roles } = Route.useLoaderData()

  const [usersResult, setUsersResult] = useState<ListUsersResult>(initialUsers)
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [selectedRoleId, setSelectedRoleId] = useState('all')
  const [isLoading, setIsLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserListItem | null>(null)
  const [resetPasswordUser, setResetPasswordUser] =
    useState<UserListItem | null>(null)
  const [deletingUser, setDeletingUser] = useState<UserListItem | null>(null)
  const requestIdRef = useRef(0)

  useEffect(() => {
    setUsersResult(initialUsers)
  }, [initialUsers])

  if (!hasPermission(user, PERMISSIONS.USER_MANAGE)) {
    return (
      <div className="p-8">
        <p role="alert" className="text-sm text-destructive">
          无权访问用户管理页面
        </p>
      </div>
    )
  }

  const roleSelectItems = [
    { value: 'all', label: '全部角色' },
    ...roles.map((role) => ({
      value: role.id,
      label: role.name,
    })),
  ]

  async function fetchUsers(params: {
    search: string
    roleId: string
    page: number
  }) {
    const requestId = ++requestIdRef.current
    setIsLoading(true)
    setLoadError(null)
    setActionError(null)

    try {
      const result = await listUsersFn({
        data: {
          search: params.search.trim() || undefined,
          roleId: params.roleId === 'all' ? undefined : params.roleId,
          page: params.page,
          pageSize: usersResult.pageSize || DEFAULT_USER_PAGE_SIZE,
        },
      })
      if (requestId === requestIdRef.current) {
        setUsersResult(result)
      }
    } catch {
      if (requestId === requestIdRef.current) {
        setLoadError('加载用户列表失败，请稍后重试')
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false)
      }
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextSearch = searchInput.trim()
    setAppliedSearch(nextSearch)
    void fetchUsers({
      search: nextSearch,
      roleId: selectedRoleId,
      page: 1,
    })
  }

  function handleRoleChange(nextValue: string | null) {
    const nextRoleId = nextValue ?? 'all'
    setSelectedRoleId(nextRoleId)
    void fetchUsers({
      search: appliedSearch,
      roleId: nextRoleId,
      page: 1,
    })
  }

  function handleResetFilters() {
    setSearchInput('')
    setAppliedSearch('')
    setSelectedRoleId('all')
    void fetchUsers({
      search: '',
      roleId: 'all',
      page: 1,
    })
  }

  function handlePageChange(nextPage: number) {
    void fetchUsers({
      search: appliedSearch,
      roleId: selectedRoleId,
      page: nextPage,
    })
  }

  async function handleToggleUserStatus(target: UserListItem) {
    if (togglingUserId) {
      return
    }
    const nextStatus = target.status === 'active' ? 'disabled' : 'active'
    setActionError(null)
    setTogglingUserId(target.id)

    try {
      await setUserStatusFn({
        data: {
          id: target.id,
          status: nextStatus,
        },
      })
      await fetchUsers({
        search: appliedSearch,
        roleId: selectedRoleId,
        page: usersResult.page,
      })
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          nextStatus === 'disabled'
            ? '禁用用户失败，请稍后重试'
            : '启用用户失败，请稍后重试',
        ),
      )
    } finally {
      setTogglingUserId(null)
    }
  }

  const hasActiveFilters = Boolean(appliedSearch) || selectedRoleId !== 'all'
  const totalPages = Math.max(1, usersResult.totalPages)

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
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

      <Card>
        <CardHeader className="border-b">
          <CardTitle>用户列表</CardTitle>
          <CardDescription>
            支持按账号、昵称或手机号搜索，以及按内置角色筛选
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-1 flex-wrap items-center gap-2"
            >
              <InputGroup className="w-full sm:max-w-xs">
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="搜索账号、昵称或手机号"
                  aria-label="搜索用户"
                />
              </InputGroup>
              <Button type="submit" variant="outline" disabled={isLoading}>
                搜索
              </Button>
              <Select
                value={selectedRoleId}
                onValueChange={handleRoleChange}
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
          </div>

          {loadError ? (
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
          ) : null}

          {actionError ? (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          ) : null}

          {usersResult.items.length === 0 ? (
            <Empty className="border">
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
                            item.role?.code === 'admin'
                              ? 'default'
                              : 'secondary'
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
                            disabled={togglingUserId === item.id}
                            onClick={() => void handleToggleUserStatus(item)}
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
                  第 {usersResult.page} / {totalPages} 页，共{' '}
                  {usersResult.total} 条
                </p>
                <nav
                  aria-label="pagination"
                  className="flex items-center gap-2"
                >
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
        </CardContent>
      </Card>

      <CreateUserDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        roles={roles}
        onSuccess={() =>
          fetchUsers({
            search: appliedSearch,
            roleId: selectedRoleId,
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
          fetchUsers({
            search: appliedSearch,
            roleId: selectedRoleId,
            page: usersResult.page,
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
          fetchUsers({
            search: appliedSearch,
            roleId: selectedRoleId,
            page: usersResult.page,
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
            usersResult.items.length <= 1 && usersResult.page > 1
              ? usersResult.page - 1
              : usersResult.page
          return fetchUsers({
            search: appliedSearch,
            roleId: selectedRoleId,
            page: nextPage,
          })
        }}
      />
    </div>
  )
}
