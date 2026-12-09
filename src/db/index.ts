import { drizzle } from 'drizzle-orm/d1'

import { getWorkerEnv } from '#/lib/cf-env'
import * as schema from './schema.ts'

export function getDb() {
  return drizzle(getWorkerEnv().DB, { schema })
}

export const db = new Proxy({} as ReturnType<typeof getDb>, {
  get(_target, prop) {
    const instance = getDb()
    const value: unknown = Reflect.get(instance, prop, instance)
    return typeof value === 'function' ? value.bind(instance) : value
  },
})
