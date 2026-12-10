import { describe, expect, it } from 'vitest'

import {
  AVATAR_MAX_BYTES,
  createUserFormSchema,
  deleteUserPayloadSchema,
  editUserFormSchema,
  normalizeOptionalString,
  optionalPhoneSchema,
  resetUserPasswordFormSchema,
  resetUserPasswordPayloadSchema,
  setUserStatusPayloadSchema,
  validateAvatarFile,
} from '#/lib/user-validation'

describe('user-validation schemas and helpers', () => {
  it('validates mainland China phone numbers and normalizes empty strings to null', () => {
    expect(optionalPhoneSchema.safeParse('').success).toBe(true)
    expect(optionalPhoneSchema.safeParse('   ').success).toBe(true)
    expect(optionalPhoneSchema.safeParse(null).success).toBe(true)
    expect(optionalPhoneSchema.safeParse(undefined).success).toBe(true)
    expect(optionalPhoneSchema.safeParse('13800138000').success).toBe(true)
    expect(optionalPhoneSchema.safeParse(' 19912345678 ').success).toBe(true)

    expect(optionalPhoneSchema.safeParse('12345678901').success).toBe(false)
    expect(optionalPhoneSchema.safeParse('1380013800').success).toBe(false)
    expect(optionalPhoneSchema.safeParse('138001380001').success).toBe(false)
    expect(optionalPhoneSchema.safeParse('1380013800a').success).toBe(false)

    expect(normalizeOptionalString('')).toBeNull()
    expect(normalizeOptionalString('   ')).toBeNull()
    expect(normalizeOptionalString(null)).toBeNull()
    expect(normalizeOptionalString('  13800138000  ')).toBe('13800138000')
  })

  it('validates createUserFormSchema including username, password length, confirm match, and optional name', () => {
    const valid = createUserFormSchema.safeParse({
      username: '  alice.01_  ',
      password: 'Password123',
      confirmPassword: 'Password123',
      name: '',
      phone: '',
      roleId: 'role_user',
      image: null,
    })
    expect(valid.success).toBe(true)

    const mismatch = createUserFormSchema.safeParse({
      username: 'alice',
      password: 'Password123',
      confirmPassword: 'Password456',
      name: 'Alice',
      phone: '13800138000',
      roleId: 'role_user',
      image: null,
    })
    expect(mismatch.success).toBe(false)
    if (!mismatch.success) {
      expect(
        mismatch.error.issues.some(
          (issue) =>
            issue.path.join('.') === 'confirmPassword' &&
            issue.message === '两次输入的密码不一致',
        ),
      ).toBe(true)
    }

    const shortPassword = createUserFormSchema.safeParse({
      username: 'alice',
      password: '1234567',
      confirmPassword: '1234567',
      name: '',
      phone: '',
      roleId: 'role_user',
      image: null,
    })
    expect(shortPassword.success).toBe(false)

    const invalidUsername = createUserFormSchema.safeParse({
      username: 'ab',
      password: 'Password123',
      confirmPassword: 'Password123',
      name: '',
      phone: '',
      roleId: 'role_user',
      image: null,
    })
    expect(invalidUsername.success).toBe(false)
  })

  it('validates editUserFormSchema with required name, optional phone, and roleId', () => {
    expect(
      editUserFormSchema.safeParse({
        name: 'Alice Updated',
        phone: '',
        roleId: 'role_admin',
        image: '/api/files/avatars/a.png',
      }).success,
    ).toBe(true)

    expect(
      editUserFormSchema.safeParse({
        name: '   ',
        phone: '',
        roleId: 'role_admin',
        image: null,
      }).success,
    ).toBe(false)
  })

  it('validates avatar file mime type and <= 2MB size', () => {
    expect(
      validateAvatarFile({
        name: 'avatar.jpg',
        type: 'image/jpeg',
        size: 1024,
      }),
    ).toEqual({ valid: true })
    expect(
      validateAvatarFile({
        name: 'avatar.png',
        type: 'image/png',
        size: AVATAR_MAX_BYTES,
      }),
    ).toEqual({ valid: true })
    expect(
      validateAvatarFile({
        name: 'avatar.webp',
        type: 'image/webp',
        size: 512,
      }),
    ).toEqual({ valid: true })

    expect(
      validateAvatarFile({
        name: 'avatar.gif',
        type: 'image/gif',
        size: 512,
      }),
    ).toEqual({
      valid: false,
      error: '仅支持 JPG、PNG 或 WebP 格式的图片',
    })

    expect(
      validateAvatarFile({
        name: 'huge.png',
        type: 'image/png',
        size: AVATAR_MAX_BYTES + 1,
      }),
    ).toEqual({
      valid: false,
      error: '头像文件大小不能超过 2MB',
    })

    expect(
      validateAvatarFile({
        name: 'empty.png',
        type: 'image/png',
        size: 0,
      }),
    ).toEqual({
      valid: false,
      error: '头像文件不能为空',
    })
  })

  it('validates resetUserPasswordFormSchema and lifecycle payload schemas', () => {
    expect(
      resetUserPasswordFormSchema.safeParse({
        password: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }).success,
    ).toBe(true)

    const shortResult = resetUserPasswordFormSchema.safeParse({
      password: 'short',
      confirmPassword: 'short',
    })
    expect(shortResult.success).toBe(false)

    const mismatchResult = resetUserPasswordFormSchema.safeParse({
      password: 'NewPassword123',
      confirmPassword: 'OtherPassword123',
    })
    expect(mismatchResult.success).toBe(false)
    if (!mismatchResult.success) {
      expect(
        mismatchResult.error.issues.some(
          (issue) =>
            issue.path.join('.') === 'confirmPassword' &&
            issue.message === '两次输入的密码不一致',
        ),
      ).toBe(true)
    }

    expect(
      resetUserPasswordPayloadSchema.safeParse({
        id: 'user-1',
        password: 'NewPassword123',
      }).success,
    ).toBe(true)
    expect(
      resetUserPasswordPayloadSchema.safeParse({
        id: '   ',
        password: 'NewPassword123',
      }).success,
    ).toBe(false)

    expect(
      setUserStatusPayloadSchema.safeParse({
        id: 'user-1',
        status: 'disabled',
      }).success,
    ).toBe(true)
    expect(
      setUserStatusPayloadSchema.safeParse({
        id: 'user-1',
        status: 'pending',
      }).success,
    ).toBe(false)

    expect(
      deleteUserPayloadSchema.safeParse({
        id: 'user-1',
      }).success,
    ).toBe(true)
    expect(
      deleteUserPayloadSchema.safeParse({
        id: '',
      }).success,
    ).toBe(false)
  })
})
