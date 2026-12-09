import { auth } from '#/lib/auth'

export async function getRequestSession(request: Request) {
  try {
    return await auth.api.getSession({ headers: request.headers })
  } catch {
    return null
  }
}

export async function requireSessionIfPrivate(
  request: Request,
  isPrivate: boolean,
): Promise<Response | null> {
  if (!isPrivate) return null
  const session = await getRequestSession(request)
  if (session?.user) return null
  return Response.json({ error: 'Unauthorized' }, { status: 401 })
}
