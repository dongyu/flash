import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { customSession, username } from 'better-auth/plugins'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { eq } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '../db/schema.ts'
import type { UserStatus } from '../db/schema.ts'
import type { Permission } from './permissions.ts'
import type { AppDatabase } from './role-service.ts'
import { createRoleService } from './role-service.ts'

type DrizzleDb = Parameters<typeof drizzleAdapter>[0]

export interface CreateAuthOptions {
  db: DrizzleDb
  secret?: string
  baseURL?: string
}

export function createAuth({ db, secret, baseURL }: CreateAuthOptions) {
  const queryDb = db as unknown as BaseSQLiteDatabase<
    'async',
    unknown,
    typeof schema
  >
  const roleService = createRoleService(db as AppDatabase)

  return betterAuth({
    ...(secret ? { secret } : {}),
    ...(baseURL ? { baseURL } : {}),
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
      usePlural: false,
      camelCase: false,
      transaction: false,
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
    },
    user: {
      additionalFields: {
        roleId: {
          type: 'string',
          required: false,
          input: false,
        },
        phone: {
          type: 'string',
          required: false,
          input: false,
        },
        status: {
          type: 'string',
          required: false,
          defaultValue: 'active',
          input: false,
        },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (sessionData) => {
            const rows = await queryDb
              .select({ status: schema.user.status })
              .from(schema.user)
              .where(eq(schema.user.id, sessionData.userId))
              .limit(1)

            if (rows.length > 0 && rows[0].status === 'disabled') {
              throw new APIError('FORBIDDEN', {
                code: 'USER_DISABLED',
                message: '账号已被禁用，无法登录',
              })
            }
          },
        },
      },
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/get-session') {
          return
        }
        const returned = ctx.context.returned as
          { user?: { id?: string; status?: string } } | null | undefined
        if (returned?.user?.status === 'disabled' && returned.user.id) {
          await ctx.context.internalAdapter.deleteUserSessions(returned.user.id)
          return ctx.json(null)
        }
      }),
    },
    plugins: [
      username(),
      customSession(async ({ user, session }) => {
        const userRecord = user as typeof user & {
          username?: string | null
          phone?: string | null
          status?: string | null
          roleId?: string | null
        }
        const resolvedRole = userRecord.roleId
          ? await roleService.getRoleById(userRecord.roleId)
          : null
        const resolvedStatus: UserStatus =
          userRecord.status === 'disabled' ? 'disabled' : 'active'

        return {
          session,
          user: {
            ...user,
            username: userRecord.username ?? null,
            phone: userRecord.phone ?? null,
            status: resolvedStatus,
            role: resolvedRole
              ? {
                  id: resolvedRole.id,
                  code: resolvedRole.code,
                  name: resolvedRole.name,
                }
              : null,
            permissions: resolvedRole
              ? resolvedRole.permissions
              : ([] as Array<Permission>),
          },
        }
      }),
      tanstackStartCookies(),
    ],
  })
}

export type AuthInstance = ReturnType<typeof createAuth>

export function createLazyAuth(resolveOptions: () => CreateAuthOptions) {
  let cachedAuth: AuthInstance | undefined
  let cachedKey: string | undefined

  function getAuth(): AuthInstance {
    const options = resolveOptions()
    const key = `${options.secret ?? ''}\0${options.baseURL ?? ''}`
    if (!cachedAuth || cachedKey !== key) {
      cachedAuth = createAuth(options)
      cachedKey = key
    }
    return cachedAuth
  }

  const auth = new Proxy({} as AuthInstance, {
    get(_target, prop) {
      const instance = getAuth()
      const value: unknown = Reflect.get(instance, prop, instance)
      return typeof value === 'function' ? value.bind(instance) : value
    },
  })

  return { getAuth, auth }
}
