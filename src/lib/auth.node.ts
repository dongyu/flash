import { db } from '#/db/index.node'
import { createLazyAuth } from '#/lib/auth-shared'

export { createAuth } from '#/lib/auth-shared'
export type { AuthInstance, CreateAuthOptions } from '#/lib/auth-shared'

function readEnvVar(
  name: 'BETTER_AUTH_SECRET' | 'BETTER_AUTH_URL',
): string | undefined {
  const value = process.env[name]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

export const { getAuth, auth } = createLazyAuth(() => ({
  db,
  secret: readEnvVar('BETTER_AUTH_SECRET'),
  baseURL: readEnvVar('BETTER_AUTH_URL'),
}))
