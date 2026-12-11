import { createCsvResponse } from '#/lib/csv'
import type { CsvColumn } from '#/lib/csv'
import { AuthorizationError, PERMISSIONS } from '#/lib/permissions'
import {
  UserManagementError,
  createUserManagementService,
} from '#/lib/user-management-service'
import type { UserListItem } from '#/lib/user-management-service'
import type { UserManagementServerDeps } from '#/lib/user-management.server'
import {
  requireAuthorizedSession,
  resolveUserServerDeps,
} from '#/lib/user-server-shared.server'
import { exportUsersPayloadSchema } from '#/lib/user-validation'

export interface UsersExportHandlerDeps extends UserManagementServerDeps {
  maxRows?: number
  now?: () => Date
}

export const USER_EXPORT_COLUMNS: readonly CsvColumn<UserListItem>[] = [
  { header: '账号', accessor: (row) => row.username ?? '' },
  { header: '姓名', accessor: (row) => row.name },
  { header: '手机号', accessor: (row) => row.phone ?? '' },
  { header: '角色', accessor: (row) => row.role?.name ?? '未分配' },
  {
    header: '状态',
    accessor: (row) => (row.status === 'active' ? '正常' : '已禁用'),
  },
  { header: '创建时间', accessor: (row) => row.createdAt },
]

function formatExportFilename(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const datePart = `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`
  const timePart = `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
  return `users-${datePart}-${timePart}.csv`
}

export async function handleUsersExportRequest(
  request: Request,
  deps?: UsersExportHandlerDeps,
): Promise<Response> {
  try {
    await requireAuthorizedSession(
      request.headers,
      PERMISSIONS.USER_MANAGE,
      deps?.auth,
    )

    let rawBody: unknown
    try {
      rawBody = await request.json()
    } catch {
      return Response.json(
        { error: '请求体必须为有效的 JSON' },
        { status: 400 },
      )
    }

    const parsed = exportUsersPayloadSchema.safeParse(rawBody)
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? '导出参数无效' },
        { status: 400 },
      )
    }

    const resolved = resolveUserServerDeps(deps)
    const service = createUserManagementService(
      resolved.db,
      resolved.serviceDeps,
    )
    const rows = await service.exportUsers({
      ...parsed.data,
      maxRows: deps?.maxRows,
    })

    const filename = formatExportFilename((deps?.now ?? (() => new Date()))())
    return createCsvResponse({
      columns: USER_EXPORT_COLUMNS,
      rows,
      filename,
    })
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof UserManagementError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    return Response.json(
      { error: '导出用户失败，请稍后重试' },
      { status: 500 },
    )
  }
}
