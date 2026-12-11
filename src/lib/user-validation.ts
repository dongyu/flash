import { z } from 'zod'

export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 30
export const USERNAME_PATTERN = /^[a-zA-Z0-9_.]+$/

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

export const NAME_MAX_LENGTH = 100
export const CHINA_PHONE_PATTERN = /^1[3-9]\d{9}$/

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export const AVATAR_ACCEPTED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

const AVATAR_MIME_SET = new Set<string>(AVATAR_ACCEPTED_MIME_TYPES)
const AVATAR_EXTENSION_PATTERN = /\.(jpe?g|png|webp)$/i

export function normalizeOptionalString(
  value: string | null | undefined,
): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export const usernameSchema = z
  .string()
  .trim()
  .min(1, '请输入账号')
  .min(USERNAME_MIN_LENGTH, `账号长度至少为 ${USERNAME_MIN_LENGTH} 个字符`)
  .max(USERNAME_MAX_LENGTH, `账号长度不能超过 ${USERNAME_MAX_LENGTH} 个字符`)
  .regex(USERNAME_PATTERN, '账号只能包含字母、数字、下划线和点号')

export const passwordSchema = z
  .string()
  .min(1, '请输入密码')
  .min(PASSWORD_MIN_LENGTH, `密码长度至少为 ${PASSWORD_MIN_LENGTH} 个字符`)
  .max(PASSWORD_MAX_LENGTH, `密码长度不能超过 ${PASSWORD_MAX_LENGTH} 个字符`)

export const optionalNameSchema = z
  .string()
  .trim()
  .max(NAME_MAX_LENGTH, `昵称长度不能超过 ${NAME_MAX_LENGTH} 个字符`)
  .nullable()
  .optional()

export const requiredNameSchema = z
  .string()
  .trim()
  .min(1, '请输入昵称')
  .max(NAME_MAX_LENGTH, `昵称长度不能超过 ${NAME_MAX_LENGTH} 个字符`)

export const optionalPhoneSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .refine(
    (value) => !value || CHINA_PHONE_PATTERN.test(value),
    '请输入有效的中国大陆手机号',
  )

export const optionalImageSchema = z.string().trim().nullable().optional()

export const roleIdSchema = z.string().trim().min(1, '请选择角色')
export const userIdSchema = z.string().trim().min(1, '用户 ID 不能为空')
export const userStatusSchema = z.enum(['active', 'disabled'], {
  message: '无效的用户状态',
})

export const createUserPayloadSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  name: optionalNameSchema,
  phone: optionalPhoneSchema,
  roleId: roleIdSchema,
  image: optionalImageSchema,
})

export const createUserFormSchema = createUserPayloadSchema
  .extend({
    confirmPassword: z.string().min(1, '请再次输入密码'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: '两次输入的密码不一致',
    path: ['confirmPassword'],
  })

export const editUserFormSchema = z.object({
  name: requiredNameSchema,
  phone: optionalPhoneSchema,
  roleId: roleIdSchema,
  image: optionalImageSchema,
})

export const updateUserPayloadSchema = z.object({
  id: userIdSchema,
  name: requiredNameSchema.optional(),
  phone: optionalPhoneSchema,
  roleId: roleIdSchema.optional(),
  image: optionalImageSchema,
})

export const resetUserPasswordFormSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, '请再次输入密码'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: '两次输入的密码不一致',
    path: ['confirmPassword'],
  })

export const resetUserPasswordPayloadSchema = z.object({
  id: userIdSchema,
  password: passwordSchema,
})

export const setUserStatusPayloadSchema = z.object({
  id: userIdSchema,
  status: userStatusSchema,
})

export const deleteUserPayloadSchema = z.object({
  id: userIdSchema,
})

export const accountProfileFormSchema = z.object({
  name: requiredNameSchema,
  phone: optionalPhoneSchema,
  image: optionalImageSchema,
})

export const updateMyProfilePayloadSchema = accountProfileFormSchema.strict()

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, '请输入原密码'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, '请再次输入新密码'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: '两次输入的新密码不一致',
    path: ['confirmPassword'],
  })

export const changeMyPasswordPayloadSchema = changePasswordFormSchema

const optionalQueryStringSchema = z.preprocess(
  (value) =>
    typeof value === 'string' ? value.trim() || undefined : undefined,
  z.string().max(100).optional(),
)

const optionalQueryRoleIdSchema = z.preprocess((value) => {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed && trimmed !== 'all' ? trimmed : undefined
}, z.string().optional())

const optionalQueryPageSchema = z.preprocess((value) => {
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim().length > 0
        ? Number(value)
        : Number.NaN
  return Number.isInteger(num) && num > 1 ? num : undefined
}, z.number().int().min(2).optional())

export const usersSearchParamsSchema = z.object({
  search: optionalQueryStringSchema,
  roleId: optionalQueryRoleIdSchema,
  page: optionalQueryPageSchema,
})

export const usersFilterFormSchema = z.object({
  search: z.string().max(100, '搜索关键词不能超过 100 个字符'),
  roleId: z.string(),
})

export const exportUsersPayloadSchema = z.object({
  search: z
    .string()
    .trim()
    .max(100, '搜索关键词不能超过 100 个字符')
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  roleId: z
    .string()
    .trim()
    .optional()
    .transform((value) =>
      value && value.length > 0 && value !== 'all' ? value : undefined,
    ),
  selectedIds: z
    .array(z.string().trim().min(1, '选中的用户 ID 不能为空'))
    .min(1, '请至少选择一个用户')
    .max(10_000, '单次最多选择 10000 个用户')
    .optional(),
})

export type CreateUserFormValues = z.infer<typeof createUserFormSchema>
export type EditUserFormValues = z.infer<typeof editUserFormSchema>
export type ResetUserPasswordFormValues = z.infer<
  typeof resetUserPasswordFormSchema
>
export type AccountProfileFormValues = z.infer<typeof accountProfileFormSchema>
export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>
export type UsersSearchParams = z.infer<typeof usersSearchParamsSchema>
export type UsersFilterFormValues = z.infer<typeof usersFilterFormSchema>
export type ExportUsersPayload = z.infer<typeof exportUsersPayloadSchema>

export function parseUsersSearch(
  raw: Record<string, unknown>,
): UsersSearchParams {
  const parsed = usersSearchParamsSchema.safeParse(raw)
  if (!parsed.success) {
    return {}
  }

  const next: UsersSearchParams = {}
  if (parsed.data.search) {
    next.search = parsed.data.search
  }
  if (parsed.data.roleId) {
    next.roleId = parsed.data.roleId
  }
  if (parsed.data.page) {
    next.page = parsed.data.page
  }
  return next
}

export function getUserInitials(
  name?: string | null,
  username?: string | null,
): string {
  const source = name?.trim() || username?.trim() || 'U'
  return source.charAt(0).toUpperCase()
}

export function validateAvatarFile(file: {
  name: string
  type: string
  size: number
}): { valid: true } | { valid: false; error: string } {
  const normalizedType = file.type.trim().toLowerCase()
  const isAllowedType = normalizedType
    ? AVATAR_MIME_SET.has(normalizedType)
    : AVATAR_EXTENSION_PATTERN.test(file.name)

  if (!isAllowedType) {
    return {
      valid: false,
      error: '仅支持 JPG、PNG 或 WebP 格式的图片',
    }
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: '头像文件不能为空',
    }
  }

  if (file.size > AVATAR_MAX_BYTES) {
    return {
      valid: false,
      error: '头像文件大小不能超过 2MB',
    }
  }

  return { valid: true }
}
