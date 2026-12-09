import { auth } from '#/lib/auth'
import type { AuthInstance } from '#/lib/auth-shared'

export async function getSessionFromHeaders(
  headers: Headers,
  authInstance: AuthInstance = auth,
) {
  const session = await authInstance.api.getSession({ headers })
  return session ?? null
}
