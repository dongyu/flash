import { db } from '#/db'
import { createLazyAuth } from '#/lib/auth-shared'
import { getWorkerEnv } from '#/lib/cf-env'

export { createAuth } from '#/lib/auth-shared'
export type { AuthInstance, CreateAuthOptions } from '#/lib/auth-shared'

type WorkerAuthEnv = Cloudflare.Env & {
  BETTER_AUTH_SECRET?: string
  BETTER_AUTH_URL?: string
}

function readEnvVar(name: keyof WorkerAuthEnv & string): string | undefined {
  const env = getWorkerEnv() as WorkerAuthEnv
  const fromWorker = env[name]
  if (typeof fromWorker === 'string' && fromWorker.length > 0) {
    return fromWorker
  }
  if (typeof process !== 'undefined') {
    const fromProcess = process.env[name]
    if (typeof fromProcess === 'string' && fromProcess.length > 0) {
      return fromProcess
    }
  }
  return undefined
}

export const { getAuth, auth } = createLazyAuth(() => ({
  db,
  secret: readEnvVar('BETTER_AUTH_SECRET'),
  baseURL: readEnvVar('BETTER_AUTH_URL'),
}))
