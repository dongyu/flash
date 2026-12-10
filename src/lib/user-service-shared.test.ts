// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { createAuthUser } from '#/lib/auth-users'
import { createRoleService } from '#/lib/role-service'
import {
  cleanupReplacedAvatar,
  ensurePhoneAvailable,
  validateAndNormalizePhone,
} from '#/lib/user-service-shared'
import type { QueryableUserDb } from '#/lib/user-service-shared'
import { createTestAuthContext } from '#/test/auth-sqlite'

describe('user-service-shared', () => {
  it('normalizes valid phones and invokes createError for invalid phones', () => {
    const createError = (message: string) => new Error(`custom:${message}`)

    expect(validateAndNormalizePhone('  13800138000  ', createError)).toBe(
      '13800138000',
    )
    expect(validateAndNormalizePhone('   ', createError)).toBeNull()
    expect(validateAndNormalizePhone(null, createError)).toBeNull()

    expect(() => validateAndNormalizePhone('12345', createError)).toThrow(
      'custom:请输入有效的中国大陆手机号',
    )
  })

  it('checks phone uniqueness excluding optional userId', async () => {
    const { sqlite, db, auth } = createTestAuthContext()
    try {
      const roleService = createRoleService(db)
      const { user } = await roleService.ensureSystemRoles()
      const alice = await createAuthUser({
        auth,
        db,
        username: 'alice',
        password: 'Password123!',
        phone: '13800138001',
        roleId: user.id,
      })

      const queryDb = db as unknown as QueryableUserDb
      const createConflict = (message: string) =>
        new Error(`conflict:${message}`)

      await expect(
        ensurePhoneAvailable(queryDb, null, undefined, createConflict),
      ).resolves.toBeUndefined()
      await expect(
        ensurePhoneAvailable(queryDb, '13800138001', alice.id, createConflict),
      ).resolves.toBeUndefined()
      await expect(
        ensurePhoneAvailable(queryDb, '13800138001', undefined, createConflict),
      ).rejects.toThrow('conflict:该手机号已被其他用户使用')
    } finally {
      sqlite.close()
    }
  })

  it('deletes only replaced managed avatar keys and swallows storage failures', async () => {
    const deleteStorageObject = vi.fn().mockResolvedValue(undefined)

    await cleanupReplacedAvatar(
      { deleteStorageObject, publicBaseUrl: 'https://cdn.example.com' },
      'https://cdn.example.com/avatars/old.png',
      '/api/files/avatars/new.png',
    )
    expect(deleteStorageObject).toHaveBeenCalledWith('avatars/old.png')

    deleteStorageObject.mockClear()
    await cleanupReplacedAvatar(
      { deleteStorageObject, publicBaseUrl: 'https://cdn.example.com' },
      'https://cdn.example.com/avatars/same.png',
      '/api/files/avatars/same.png',
    )
    expect(deleteStorageObject).not.toHaveBeenCalled()

    deleteStorageObject.mockRejectedValueOnce(new Error('storage down'))
    await expect(
      cleanupReplacedAvatar(
        { deleteStorageObject },
        '/api/files/avatars/old.png',
        null,
      ),
    ).resolves.toBeUndefined()
  })
})
