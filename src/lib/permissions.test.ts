import { describe, expect, it } from 'vitest'

import {
  ALL_PERMISSIONS,
  AuthorizationError,
  PERMISSIONS,
  PERMISSION_DEFINITIONS,
  SYSTEM_ROLE_CODES,
  SYSTEM_ROLE_DEFINITIONS,
  hasPermission,
  isValidPermission,
  requirePermission,
} from '#/lib/permissions'

describe('PERMISSIONS catalog and RBAC guards', () => {
  it('defines the built-in permission catalog and system role definitions', () => {
    expect(PERMISSIONS).toEqual({
      ACCOUNT_MANAGE: 'account:manage',
      USER_READ: 'user:read',
      USER_MANAGE: 'user:manage',
      ROLE_READ: 'role:read',
      ROLE_MANAGE: 'role:manage',
      CMS_READ: 'cms:read',
      CMS_WRITE: 'cms:write',
      CMS_PUBLISH: 'cms:publish',
      CMS_MEDIA: 'cms:media',
    })

    expect(ALL_PERMISSIONS).toEqual([
      'account:manage',
      'user:read',
      'user:manage',
      'role:read',
      'role:manage',
      'cms:read',
      'cms:write',
      'cms:publish',
      'cms:media',
    ])

    for (const permission of ALL_PERMISSIONS) {
      expect(PERMISSION_DEFINITIONS[permission].key).toBe(permission)
      expect(PERMISSION_DEFINITIONS[permission].label).toBeTruthy()
      expect(PERMISSION_DEFINITIONS[permission].description).toBeTruthy()
    }

    expect(SYSTEM_ROLE_CODES).toEqual({
      ADMIN: 'admin',
      EDITOR: 'editor',
      USER: 'user',
    })

    expect(SYSTEM_ROLE_DEFINITIONS.admin.isSystem).toBe(true)
    expect(SYSTEM_ROLE_DEFINITIONS.admin.permissions).toEqual(ALL_PERMISSIONS)
    expect(SYSTEM_ROLE_DEFINITIONS.editor.isSystem).toBe(true)
    expect(SYSTEM_ROLE_DEFINITIONS.editor.permissions).toEqual([
      'cms:read',
      'cms:write',
      'cms:media',
    ])
    expect(SYSTEM_ROLE_DEFINITIONS.editor.permissions).not.toContain(
      'cms:publish',
    )
    expect(SYSTEM_ROLE_DEFINITIONS.user.isSystem).toBe(true)
    expect(SYSTEM_ROLE_DEFINITIONS.user.permissions).toEqual(['account:manage'])

    expect(isValidPermission('user:manage')).toBe(true)
    expect(isValidPermission('cms:read')).toBe(true)
    expect(isValidPermission('cms:publish')).toBe(true)
    expect(isValidPermission('unknown:perm')).toBe(false)
  })

  it('evaluates hasPermission across user, session, permission array, and empty subjects', () => {
    expect(
      hasPermission(
        { permissions: ['account:manage', 'user:read'] },
        'user:read',
      ),
    ).toBe(true)
    expect(
      hasPermission({ permissions: ['account:manage'] }, 'user:manage'),
    ).toBe(false)

    expect(
      hasPermission({ user: { permissions: ['role:manage'] } }, 'role:manage'),
    ).toBe(true)
    expect(hasPermission({ user: { permissions: [] } }, 'account:manage')).toBe(
      false,
    )

    expect(hasPermission(['user:manage'], 'user:manage')).toBe(true)
    expect(hasPermission([], 'user:manage')).toBe(false)

    expect(hasPermission(null, 'account:manage')).toBe(false)
    expect(hasPermission(undefined, 'account:manage')).toBe(false)
    expect(hasPermission({ user: null }, 'account:manage')).toBe(false)
  })

  it('throws 401 UNAUTHORIZED or 403 FORBIDDEN in requirePermission and passes when authorized', () => {
    expect(() => requirePermission(null, 'account:manage')).toThrowError(
      AuthorizationError,
    )

    try {
      requirePermission({ user: null }, 'user:manage')
      expect.unreachable('Expected AuthorizationError')
    } catch (error) {
      expect(error).toBeInstanceOf(AuthorizationError)
      expect((error as AuthorizationError).code).toBe('UNAUTHORIZED')
      expect((error as AuthorizationError).status).toBe(401)
    }

    try {
      requirePermission({ permissions: ['account:manage'] }, 'user:manage')
      expect.unreachable('Expected AuthorizationError')
    } catch (error) {
      expect(error).toBeInstanceOf(AuthorizationError)
      expect((error as AuthorizationError).code).toBe('FORBIDDEN')
      expect((error as AuthorizationError).status).toBe(403)
    }

    expect(() =>
      requirePermission(
        { user: { permissions: ['account:manage', 'user:manage'] } },
        'user:manage',
      ),
    ).not.toThrow()
  })
})
