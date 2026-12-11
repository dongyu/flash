import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  like,
  lte,
  or,
  sql,
} from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '#/db/schema'
import type { CmsEntryType } from '#/db/schema'
import {
  CmsEntryError,
  hydrateCmsEntryRows,
} from '#/lib/cms-entry-service'
import type {
  CmsEntryRecord,
  ListCmsEntriesResult,
} from '#/lib/cms-entry-service'
import { publicPostsQuerySchema } from '#/lib/cms-public-validation'
import type { AppDatabase } from '#/lib/role-service'

type QueryableDb = BaseSQLiteDatabase<'async', unknown, typeof schema>

export interface ListPublicPostsQuery {
  search?: string
  category?: string
  tag?: string
  page?: number
  pageSize?: number
}

export interface CmsPublicCategoryRecord {
  id: string
  name: string
  slug: string
  description: string | null
  postCount: number
}

export interface CmsPublicTagRecord {
  id: string
  name: string
  slug: string
  postCount: number
}

export interface PublicEntryLookupResult {
  entry: CmsEntryRecord
  isPreview: boolean
}

export function isCmsEntryPubliclyVisible(
  entry: { status: string; publishedAt: string | Date | null },
  now: Date = new Date(),
): boolean {
  if (entry.status !== 'published') {
    return false
  }
  if (entry.publishedAt === null) {
    return true
  }
  const timestamp =
    entry.publishedAt instanceof Date
      ? entry.publishedAt.getTime()
      : Date.parse(entry.publishedAt)
  return !Number.isNaN(timestamp) && timestamp <= now.getTime()
}

function buildPublicVisibilityCondition(now: Date) {
  return and(
    eq(schema.cmsEntry.status, 'published'),
    or(
      isNull(schema.cmsEntry.publishedAt),
      lte(schema.cmsEntry.publishedAt, now),
    ),
  )
}

export function createCmsPublicService(database: AppDatabase) {
  const db = database as QueryableDb

  async function listPublicPosts(
    rawQuery: ListPublicPostsQuery = {},
    now: Date = new Date(),
  ): Promise<ListCmsEntriesResult> {
    const parsed = publicPostsQuerySchema.safeParse(rawQuery)
    if (!parsed.success) {
      throw new CmsEntryError(
        parsed.error.issues[0]?.message ?? '查询参数无效',
        'BAD_REQUEST',
        400,
      )
    }

    const query = parsed.data
    const page = query.page
    const pageSize = query.pageSize
    const offset = (page - 1) * pageSize

    const conditions = [
      eq(schema.cmsEntry.type, 'post'),
      buildPublicVisibilityCondition(now),
    ]

    if (query.category) {
      const categories = await db
        .select({ id: schema.cmsCategory.id })
        .from(schema.cmsCategory)
        .where(eq(schema.cmsCategory.slug, query.category))
        .limit(1)

      if (categories.length === 0) {
        return {
          items: [],
          total: 0,
          page,
          pageSize,
          totalPages: 0,
        }
      }

      conditions.push(eq(schema.cmsEntry.categoryId, categories[0].id))
    }

    if (query.tag) {
      const taggedRows = await db
        .select({ entryId: schema.cmsEntryTag.entryId })
        .from(schema.cmsEntryTag)
        .innerJoin(schema.cmsTag, eq(schema.cmsEntryTag.tagId, schema.cmsTag.id))
        .where(eq(schema.cmsTag.slug, query.tag))

      if (taggedRows.length === 0) {
        return {
          items: [],
          total: 0,
          page,
          pageSize,
          totalPages: 0,
        }
      }

      conditions.push(
        inArray(
          schema.cmsEntry.id,
          taggedRows.map((row) => row.entryId),
        ),
      )
    }

    if (query.search && query.search.trim().length > 0) {
      const pattern = `%${query.search.trim()}%`
      conditions.push(
        or(
          like(schema.cmsEntry.title, pattern),
          like(schema.cmsEntry.slug, pattern),
          like(schema.cmsEntry.excerpt, pattern),
        ),
      )
    }

    const whereClause = and(...conditions)

    const [totalResult] = await db
      .select({ total: count() })
      .from(schema.cmsEntry)
      .where(whereClause)

    const total = Number(totalResult.total)
    const totalPages = Math.ceil(total / pageSize)

    const rows = await db
      .select()
      .from(schema.cmsEntry)
      .where(whereClause)
      .orderBy(
        desc(
          sql`coalesce(${schema.cmsEntry.publishedAt}, ${schema.cmsEntry.createdAt})`,
        ),
        desc(schema.cmsEntry.createdAt),
      )
      .limit(pageSize)
      .offset(offset)

    const items = await hydrateCmsEntryRows(db, rows)
    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
    }
  }

  async function getPublicEntryBySlug(input: {
    type: CmsEntryType
    slug: string
    includeUnpublished?: boolean
    now?: Date
  }): Promise<CmsEntryRecord | null> {
    const now = input.now ?? new Date()
    const visibilityCondition = buildPublicVisibilityCondition(now)
    const conditions = [
      eq(schema.cmsEntry.type, input.type),
      eq(schema.cmsEntry.slug, input.slug),
    ]

    if (!input.includeUnpublished && visibilityCondition) {
      conditions.push(visibilityCondition)
    }

    const rows = await db
      .select()
      .from(schema.cmsEntry)
      .where(and(...conditions))
      .limit(1)

    if (rows.length === 0) {
      return null
    }

    const [hydrated] = await hydrateCmsEntryRows(db, rows)
    return hydrated
  }

  async function listPublicCategories(
    now: Date = new Date(),
  ): Promise<Array<CmsPublicCategoryRecord>> {
    const [categories, countRows] = await Promise.all([
      db
        .select({
          id: schema.cmsCategory.id,
          name: schema.cmsCategory.name,
          slug: schema.cmsCategory.slug,
          description: schema.cmsCategory.description,
        })
        .from(schema.cmsCategory)
        .orderBy(asc(schema.cmsCategory.name)),
      db
        .select({
          categoryId: schema.cmsEntry.categoryId,
          total: count(),
        })
        .from(schema.cmsEntry)
        .where(
          and(
            eq(schema.cmsEntry.type, 'post'),
            buildPublicVisibilityCondition(now),
          ),
        )
        .groupBy(schema.cmsEntry.categoryId),
    ])

    const countsByCategoryId = new Map<string, number>()
    for (const row of countRows) {
      if (row.categoryId) {
        countsByCategoryId.set(row.categoryId, Number(row.total))
      }
    }

    return categories.map((category) => ({
      ...category,
      postCount: countsByCategoryId.get(category.id) ?? 0,
    }))
  }

  async function listPublicTags(
    now: Date = new Date(),
  ): Promise<Array<CmsPublicTagRecord>> {
    const [tags, countRows] = await Promise.all([
      db
        .select({
          id: schema.cmsTag.id,
          name: schema.cmsTag.name,
          slug: schema.cmsTag.slug,
        })
        .from(schema.cmsTag)
        .orderBy(asc(schema.cmsTag.name)),
      db
        .select({
          tagId: schema.cmsEntryTag.tagId,
          total: count(),
        })
        .from(schema.cmsEntryTag)
        .innerJoin(
          schema.cmsEntry,
          eq(schema.cmsEntryTag.entryId, schema.cmsEntry.id),
        )
        .where(
          and(
            eq(schema.cmsEntry.type, 'post'),
            buildPublicVisibilityCondition(now),
          ),
        )
        .groupBy(schema.cmsEntryTag.tagId),
    ])

    const countsByTagId = new Map<string, number>()
    for (const row of countRows) {
      countsByTagId.set(row.tagId, Number(row.total))
    }

    return tags.map((tag) => ({
      ...tag,
      postCount: countsByTagId.get(tag.id) ?? 0,
    }))
  }

  return {
    listPublicPosts,
    getPublicEntryBySlug,
    listPublicCategories,
    listPublicTags,
  }
}
