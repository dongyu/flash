import { db } from '#/db'
import { CmsEntryError } from '#/lib/cms-entry-service'
import { createCmsPublicService } from '#/lib/cms-public-service'
import type { CmsPublicServerDeps } from '#/lib/cms-public.server'

const PUBLIC_CACHE_CONTROL =
  'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
const NO_STORE_CACHE_CONTROL = 'no-store'

function jsonPublic(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control':
        status === 200 ? PUBLIC_CACHE_CONTROL : NO_STORE_CACHE_CONTROL,
    },
  })
}

export async function handlePublicEntriesApiRequest(
  request: Request,
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  const url = new URL(request.url)
  const searchParams = url.searchParams

  try {
    const result = await createCmsPublicService(deps?.db ?? db).listPublicPosts(
      {
        search: searchParams.get('search') ?? undefined,
        category: searchParams.get('category') ?? undefined,
        tag: searchParams.get('tag') ?? undefined,
        page: searchParams.get('page')
          ? Number(searchParams.get('page'))
          : undefined,
        pageSize: searchParams.get('pageSize')
          ? Number(searchParams.get('pageSize'))
          : undefined,
      },
    )
    return jsonPublic(result, 200)
  } catch (error) {
    if (error instanceof CmsEntryError) {
      return jsonPublic({ error: error.message }, error.status)
    }
    return jsonPublic({ error: '获取内容列表失败' }, 500)
  }
}

export async function handlePublicEntryByIdApiRequest(
  id: string,
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  const entry = await createCmsPublicService(deps?.db ?? db).getPublicEntryById(
    { id },
  )

  if (!entry) {
    return jsonPublic({ error: '内容不存在' }, 404)
  }

  return jsonPublic(entry, 200)
}

export async function handlePublicCategoriesApiRequest(
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  const items = await createCmsPublicService(
    deps?.db ?? db,
  ).listPublicCategories()
  return jsonPublic({ items }, 200)
}

export async function handlePublicTagsApiRequest(
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  const items = await createCmsPublicService(deps?.db ?? db).listPublicTags()
  return jsonPublic({ items }, 200)
}
