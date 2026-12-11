import { CmsEntryError } from '#/lib/cms-entry-service'
import { createCmsPublicService } from '#/lib/cms-public-service'
import type { CmsPublicServerDeps } from '#/lib/cms-public.server'
import { db } from '#/db'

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

export async function handlePublicPostsApiRequest(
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
      deps?.now,
    )
    return jsonPublic(result, 200)
  } catch (error) {
    if (error instanceof CmsEntryError) {
      return jsonPublic({ error: error.message }, error.status)
    }
    return jsonPublic({ error: '获取文章列表失败' }, 500)
  }
}

async function handlePublicEntryBySlugApiRequest(
  type: 'post' | 'page',
  slug: string,
  notFoundMessage: string,
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  const entry = await createCmsPublicService(deps?.db ?? db).getPublicEntryBySlug(
    {
      type,
      slug,
      includeUnpublished: false,
      now: deps?.now,
    },
  )

  if (!entry) {
    return jsonPublic({ error: notFoundMessage }, 404)
  }

  return jsonPublic(entry, 200)
}

export function handlePublicPostBySlugApiRequest(
  slug: string,
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  return handlePublicEntryBySlugApiRequest('post', slug, '文章不存在', deps)
}

export function handlePublicPageBySlugApiRequest(
  slug: string,
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  return handlePublicEntryBySlugApiRequest('page', slug, '页面不存在', deps)
}

export async function handlePublicCategoriesApiRequest(
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  const items = await createCmsPublicService(
    deps?.db ?? db,
  ).listPublicCategories(deps?.now)
  return jsonPublic({ items }, 200)
}

export async function handlePublicTagsApiRequest(
  deps?: CmsPublicServerDeps,
): Promise<Response> {
  const items = await createCmsPublicService(deps?.db ?? db).listPublicTags(
    deps?.now,
  )
  return jsonPublic({ items }, 200)
}
