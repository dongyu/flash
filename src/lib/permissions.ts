export const PERMISSION_DEFINITIONS = {
  'account:manage': {
    key: 'account:manage',
    label: '个人账户管理',
    description: '修改个人资料、头像与登录密码',
  },
  'user:read': {
    key: 'user:read',
    label: '查看用户',
    description: '查看用户列表与详情',
  },
  'user:manage': {
    key: 'user:manage',
    label: '管理用户',
    description: '创建、编辑、禁用、删除用户及重置密码',
  },
  'role:read': {
    key: 'role:read',
    label: '查看角色',
    description: '查看角色与权限配置',
  },
  'role:manage': {
    key: 'role:manage',
    label: '管理角色',
    description: '创建、编辑、删除自定义角色及分配权限',
  },
  'cms:read': {
    key: 'cms:read',
    label: '查看内容',
    description: '查看文章、页面、分类标签与草稿预览',
  },
  'cms:write': {
    key: 'cms:write',
    label: '编辑内容',
    description: '创建、编辑文章、页面、分类与标签',
  },
  'cms:publish': {
    key: 'cms:publish',
    label: '发布内容',
    description: '发布、定时发布、归档及删除 CMS 内容',
  },
  'cms:media': {
    key: 'cms:media',
    label: '管理媒体库',
    description: '上传、查看与删除媒体资源',
  },
} as const

export type Permission = keyof typeof PERMISSION_DEFINITIONS

export const PERMISSIONS = {
  ACCOUNT_MANAGE: 'account:manage',
  USER_READ: 'user:read',
  USER_MANAGE: 'user:manage',
  ROLE_READ: 'role:read',
  ROLE_MANAGE: 'role:manage',
  CMS_READ: 'cms:read',
  CMS_WRITE: 'cms:write',
  CMS_PUBLISH: 'cms:publish',
  CMS_MEDIA: 'cms:media',
} as const satisfies Record<string, Permission>

export const ALL_PERMISSIONS = Object.keys(
  PERMISSION_DEFINITIONS,
) as Array<Permission>

export const SYSTEM_ROLE_CODES = {
  ADMIN: 'admin',
  EDITOR: 'editor',
  USER: 'user',
} as const

export type SystemRoleCode =
  (typeof SYSTEM_ROLE_CODES)[keyof typeof SYSTEM_ROLE_CODES]

export const SYSTEM_ROLE_DEFINITIONS = {
  admin: {
    code: SYSTEM_ROLE_CODES.ADMIN,
    name: '管理员',
    description: '系统管理员，拥有全部权限',
    isSystem: true,
    permissions: ALL_PERMISSIONS,
  },
  editor: {
    code: SYSTEM_ROLE_CODES.EDITOR,
    name: '内容编辑',
    description: '内容编辑，可管理文章、页面与媒体库，不可发布或归档内容',
    isSystem: true,
    permissions: [
      PERMISSIONS.CMS_READ,
      PERMISSIONS.CMS_WRITE,
      PERMISSIONS.CMS_MEDIA,
    ] as ReadonlyArray<Permission>,
  },
  user: {
    code: SYSTEM_ROLE_CODES.USER,
    name: '普通用户',
    description: '普通用户，仅可管理个人账户设置',
    isSystem: true,
    permissions: [PERMISSIONS.ACCOUNT_MANAGE] as ReadonlyArray<Permission>,
  },
} as const

export type PermissionSubject =
  | ReadonlyArray<string>
  | { permissions?: ReadonlyArray<string> | null }
  | { user?: { permissions?: ReadonlyArray<string> | null } | null }
  | null
  | undefined

export type AuthorizationErrorCode = 'UNAUTHORIZED' | 'FORBIDDEN'

export class AuthorizationError extends Error {
  readonly code: AuthorizationErrorCode
  readonly status: 401 | 403

  constructor(
    message: string,
    code: AuthorizationErrorCode,
    status: 401 | 403,
  ) {
    super(message)
    this.name = 'AuthorizationError'
    this.code = code
    this.status = status
  }
}

export function isValidPermission(value: string): value is Permission {
  return Object.prototype.hasOwnProperty.call(PERMISSION_DEFINITIONS, value)
}

function extractPermissions(
  subject: PermissionSubject,
): ReadonlyArray<string> | null {
  if (!subject) {
    return null
  }
  if (Array.isArray(subject)) {
    return subject
  }
  if ('user' in subject) {
    if (!subject.user) {
      return null
    }
    return subject.user.permissions ?? []
  }
  if ('permissions' in subject) {
    return subject.permissions ?? []
  }
  return null
}

export function hasPermission(
  subject: PermissionSubject,
  permission: Permission,
): boolean {
  const permissions = extractPermissions(subject)
  if (!permissions) {
    return false
  }
  return permissions.includes(permission)
}

export function requirePermission(
  subject: PermissionSubject,
  permission: Permission,
): void {
  const permissions = extractPermissions(subject)
  if (!permissions) {
    throw new AuthorizationError('未登录或会话已失效', 'UNAUTHORIZED', 401)
  }
  if (!permissions.includes(permission)) {
    throw new AuthorizationError('无权执行该操作', 'FORBIDDEN', 403)
  }
}
