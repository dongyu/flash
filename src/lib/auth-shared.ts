import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { username } from 'better-auth/plugins'
import { tanstackStartCookies } from 'better-auth/tanstack-start'

import * as schema from '../db/schema.ts'

type DrizzleDb = Parameters<typeof drizzleAdapter>[0]

export interface CreateAuthOptions {
  db: DrizzleDb
  secret?: string
  baseURL?: string
}

export function createAuth({ db, secret, baseURL }: CreateAuthOptions) {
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
    },
    plugins: [username(), tanstackStartCookies()],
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
