import { and, count, desc, eq, inArray, like, ne, or } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '#/db/schema'
import type { CmsEntryStatus, CmsEntryType } from '#/db/schema'
import {
  DEFAULT_CMS_ENTRIES_PAGE_SIZE,
  createCmsEntryPayloadSchema,
  deleteCmsEntryPayloadSchema,
  getCmsEntryPayloadSchema,
  listCmsEntriesPayloadSchema,
  normalizeOptionalEntryText,
  slugifyEntryTitle,
  updateCmsEntryPayloadSchema,
} from '#/lib/cms-entry-validation'
import type { AppDatabase } from '#/lib/role-service'

type QueryableDb = BaseSQLiteDatabase<'async', unknown, typeof schema>

export type CmsEntryErrorCode = 'BAD_REQUEST' | 'NOT_FOUND' | 'CONFLICT'

export class CmsEntryError extends Error {
  readonly code: CmsEntryErrorCode
  readonly status: 400 | 404 | 409

  constructor(
    message: string,
    code: CmsEntryErrorCode,
    status: 400 | 404 | 409,
  ) {
    super(message)
    this.name = 'CmsEntryError'
    this.code = code
    this.status = status
  }
}

export interface CmsEntryCategorySummary {
  id: string
  name: string
  slug: string
}

export interface CmsEntryTagSummary {
  id: string
  name: string
  slug: string
}

export interface CmsEntryAuthorSummary {
  id: string
  name: string
}

export interface CmsEntryCoverAssetSummary {
  id: string
  url: string
  filename: string
  alt: string | null
}

export interface CmsEntryRecord {
  id: string
  type: CmsEntryType
  title: string
  slug: string
  excerpt: string | null
  content: string
  status: CmsEntryStatus
  publishedAt: string | null
  categoryId: string | null
  category: CmsEntryCategorySummary | null
  tags: Array<CmsEntryTagSummary>
  coverAssetId: string | null
  coverAsset: CmsEntryCoverAssetSummary | null
  authorId: string | null
  author: CmsEntryAuthorSummary | null
  metaTitle: string | null
  metaDescription: string | null
  createdAt: string
  updatedAt: string
}

export interface ListCmsEntriesQuery {
  search?: string
  type?: CmsEntryType
  status?: CmsEntryStatus
  categoryId?: string
  page?: number
  pageSize?: number
}

export interface ListCmsEntriesResult {
  items: Array<CmsEntryRecord>
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface CreateCmsEntryInput {
  type: CmsEntryType
  title: string
  slug?: string | null
  excerpt?: string | null
  content?: string
  status?: CmsEntryStatus
  publishedAt?: string | null
  categoryId?: string | null
  tagIds?: Array<string>
  coverAssetId?: string | null
  metaTitle?: string | null
  metaDescription?: string | null
}

export interface UpdateCmsEntryInput extends CreateCmsEntryInput {
  id: string
}

export interface GetCmsEntryInput {
  id: string
}

export interface DeleteCmsEntryInput {
  id: string
}

export interface DeleteCmsEntryResult {
  deleted: true
  id: string
}

function resolvePublishedAt(
  status: CmsEntryStatus,
  rawPublishedAt: string | null | undefined,
  existingPublishedAt?: Date | null,
): Date | null {
  const normalized = normalizeOptionalEntryText(rawPublishedAt)
  if (normalized) {
    return new Date(normalized)
  }
  if (rawPublishedAt === null) {
    return status === 'published' ? new Date() : null
  }
  if (status === 'published') {
    return existingPublishedAt ?? new Date()
  }
  return existingPublishedAt ?? null
}

function formatUniqueSlugError(type: CmsEntryType, slug: string): CmsEntryError {
  const typeLabel = type === 'post' ? '文章' : '页面'
  return new CmsEntryError(
    `${typeLabel} Slug "${slug}" 已存在`,
    'CONFLICT',
    409,
  )
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes('UNIQUE constraint failed') ||
      error.message.includes('SQLITE_CONSTRAINT_UNIQUE'))
  )
}

export async function hydrateCmsEntryRows(
  db: QueryableDb,
  rows: Array<typeof schema.cmsEntry.$inferSelect>,
): Promise<Array<CmsEntryRecord>> {
  if (rows.length === 0) {
    return []
  }

  const entryIds = rows.map((row) => row.id)
  const categoryIds = Array.from(
    new Set(rows.map((row) => row.categoryId).filter((id): id is string => Boolean(id))),
  )
  const coverAssetIds = Array.from(
    new Set(
      rows.map((row) => row.coverAssetId).filter((id): id is string => Boolean(id)),
    ),
  )
  const authorIds = Array.from(
    new Set(rows.map((row) => row.authorId).filter((id): id is string => Boolean(id))),
  )

  const [categories, coverAssets, authors, entryTagRows] = await Promise.all([
    categoryIds.length > 0
      ? db
          .select({
            id: schema.cmsCategory.id,
            name: schema.cmsCategory.name,
            slug: schema.cmsCategory.slug,
          })
          .from(schema.cmsCategory)
          .where(inArray(schema.cmsCategory.id, categoryIds))
      : Promise.resolve([]),
    coverAssetIds.length > 0
      ? db
          .select({
            id: schema.mediaAsset.id,
            url: schema.mediaAsset.url,
            filename: schema.mediaAsset.filename,
            alt: schema.mediaAsset.alt,
          })
          .from(schema.mediaAsset)
          .where(inArray(schema.mediaAsset.id, coverAssetIds))
      : Promise.resolve([]),
    authorIds.length > 0
      ? db
          .select({
            id: schema.user.id,
            name: schema.user.name,
          })
          .from(schema.user)
          .where(inArray(schema.user.id, authorIds))
      : Promise.resolve([]),
    db
      .select({
        entryId: schema.cmsEntryTag.entryId,
        tagId: schema.cmsTag.id,
        tagName: schema.cmsTag.name,
        tagSlug: schema.cmsTag.slug,
      })
      .from(schema.cmsEntryTag)
      .innerJoin(schema.cmsTag, eq(schema.cmsEntryTag.tagId, schema.cmsTag.id))
      .where(inArray(schema.cmsEntryTag.entryId, entryIds)),
  ])

  const categoryMap = new Map(categories.map((cat) => [cat.id, cat]))
  const coverAssetMap = new Map(coverAssets.map((asset) => [asset.id, asset]))
  const authorMap = new Map(authors.map((author) => [author.id, author]))
  const tagsByEntryId = new Map<string, Array<CmsEntryTagSummary>>()

  for (const row of entryTagRows) {
    const existing = tagsByEntryId.get(row.entryId) ?? []
    existing.push({
      id: row.tagId,
      name: row.tagName,
      slug: row.tagSlug,
    })
    tagsByEntryId.set(row.entryId, existing)
  }

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    content: row.content,
    status: row.status,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    categoryId: row.categoryId,
    category: row.categoryId ? (categoryMap.get(row.categoryId) ?? null) : null,
    tags: tagsByEntryId.get(row.id) ?? [],
    coverAssetId: row.coverAssetId,
    coverAsset: row.coverAssetId
      ? (coverAssetMap.get(row.coverAssetId) ?? null)
      : null,
    authorId: row.authorId,
    author: row.authorId ? (authorMap.get(row.authorId) ?? null) : null,
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }))
}

export function createCmsEntryService(database: AppDatabase) {
  const db = database as QueryableDb

  function hydrateEntries(
    rows: Array<typeof schema.cmsEntry.$inferSelect>,
  ): Promise<Array<CmsEntryRecord>> {
    return hydrateCmsEntryRows(db, rows)
  }

  async function validateReferences(input: {
    categoryId: string | null
    coverAssetId: string | null
    tagIds: Array<string>
  }) {
    if (input.categoryId) {
      const categories = await db
        .select({ id: schema.cmsCategory.id })
        .from(schema.cmsCategory)
        .where(eq(schema.cmsCategory.id, input.categoryId))
        .limit(1)
      if (categories.length === 0) {
        throw new CmsEntryError('所选分类不存在', 'BAD_REQUEST', 400)
      }
    }

    if (input.coverAssetId) {
      const assets = await db
        .select({ id: schema.mediaAsset.id })
        .from(schema.mediaAsset)
        .where(eq(schema.mediaAsset.id, input.coverAssetId))
        .limit(1)
      if (assets.length === 0) {
        throw new CmsEntryError('所选封面媒体资源不存在', 'BAD_REQUEST', 400)
      }
    }

    if (input.tagIds.length > 0) {
      const existingTags = await db
        .select({ id: schema.cmsTag.id })
        .from(schema.cmsTag)
        .where(inArray(schema.cmsTag.id, input.tagIds))
      if (existingTags.length !== input.tagIds.length) {
        throw new CmsEntryError('包含不存在的标签', 'BAD_REQUEST', 400)
      }
    }
  }

  async function ensureUniqueTypeSlug(
    type: CmsEntryType,
    slug: string,
    excludeId?: string,
  ) {
    const conditions = [
      eq(schema.cmsEntry.type, type),
      eq(schema.cmsEntry.slug, slug),
      ...(excludeId ? [ne(schema.cmsEntry.id, excludeId)] : []),
    ]
    const existing = await db
      .select({ id: schema.cmsEntry.id })
      .from(schema.cmsEntry)
      .where(and(...conditions))
      .limit(1)

    if (existing.length > 0) {
      throw formatUniqueSlugError(type, slug)
    }
  }

  async function syncEntryTags(entryId: string, tagIds: Array<string>) {
    await db
      .delete(schema.cmsEntryTag)
      .where(eq(schema.cmsEntryTag.entryId, entryId))

    if (tagIds.length === 0) {
      return
    }

    await db.insert(schema.cmsEntryTag).values(
      tagIds.map((tagId) => ({
        entryId,
        tagId,
      })),
    )
  }

  return {
    async listEntries(
      rawQuery: ListCmsEntriesQuery = {},
    ): Promise<ListCmsEntriesResult> {
      const parsed = listCmsEntriesPayloadSchema.safeParse(rawQuery)
      if (!parsed.success) {
        throw new CmsEntryError(
          parsed.error.issues[0]?.message ?? '查询参数无效',
          'BAD_REQUEST',
          400,
        )
      }

      const query = parsed.data
      const page = query.page ?? 1
      const pageSize = query.pageSize ?? DEFAULT_CMS_ENTRIES_PAGE_SIZE
      const offset = (page - 1) * pageSize

      const conditions = []
      if (query.type) {
        conditions.push(eq(schema.cmsEntry.type, query.type))
      }
      if (query.status) {
        conditions.push(eq(schema.cmsEntry.status, query.status))
      }
      if (query.categoryId) {
        conditions.push(eq(schema.cmsEntry.categoryId, query.categoryId))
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

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined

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
        .orderBy(desc(schema.cmsEntry.updatedAt), desc(schema.cmsEntry.createdAt))
        .limit(pageSize)
        .offset(offset)

      const items = await hydrateEntries(rows)
      return {
        items,
        total,
        page,
        pageSize,
        totalPages,
      }
    },

    async getEntryById(id: string): Promise<CmsEntryRecord> {
      const parsed = getCmsEntryPayloadSchema.safeParse({ id })
      if (!parsed.success) {
        throw new CmsEntryError('内容 ID 无效', 'BAD_REQUEST', 400)
      }

      const rows = await db
        .select()
        .from(schema.cmsEntry)
        .where(eq(schema.cmsEntry.id, parsed.data.id))
        .limit(1)

      if (rows.length === 0) {
        throw new CmsEntryError('内容不存在', 'NOT_FOUND', 404)
      }

      const [hydrated] = await hydrateEntries(rows)
      return hydrated
    },

    async createEntry(
      rawInput: CreateCmsEntryInput,
      options: { authorId: string | null },
    ): Promise<CmsEntryRecord> {
      const parsed = createCmsEntryPayloadSchema.safeParse(rawInput)
      if (!parsed.success) {
        throw new CmsEntryError(
          parsed.error.issues[0]?.message ?? '内容参数无效',
          'BAD_REQUEST',
          400,
        )
      }

      const data = parsed.data
      const slug =
        normalizeOptionalEntryText(data.slug) ?? slugifyEntryTitle(data.title)
      const categoryId = normalizeOptionalEntryText(data.categoryId)
      const coverAssetId = normalizeOptionalEntryText(data.coverAssetId)
      const tagIds = Array.from(new Set(data.tagIds ?? []))

      await Promise.all([
        ensureUniqueTypeSlug(data.type, slug),
        validateReferences({ categoryId, coverAssetId, tagIds }),
      ])

      const id = crypto.randomUUID()
      const now = new Date()
      const publishedAt = resolvePublishedAt(data.status, data.publishedAt)

      try {
        await db.insert(schema.cmsEntry).values({
          id,
          type: data.type,
          title: data.title,
          slug,
          excerpt: normalizeOptionalEntryText(data.excerpt),
          content: data.content,
          status: data.status,
          publishedAt,
          categoryId,
          coverAssetId,
          authorId: options.authorId,
          metaTitle: normalizeOptionalEntryText(data.metaTitle),
          metaDescription: normalizeOptionalEntryText(data.metaDescription),
          createdAt: now,
          updatedAt: now,
        })
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw formatUniqueSlugError(data.type, slug)
        }
        throw error
      }

      await syncEntryTags(id, tagIds)
      return this.getEntryById(id)
    },

    async updateEntry(rawInput: UpdateCmsEntryInput): Promise<CmsEntryRecord> {
      const parsed = updateCmsEntryPayloadSchema.safeParse(rawInput)
      if (!parsed.success) {
        throw new CmsEntryError(
          parsed.error.issues[0]?.message ?? '内容参数无效',
          'BAD_REQUEST',
          400,
        )
      }

      const data = parsed.data
      const existingRows = await db
        .select()
        .from(schema.cmsEntry)
        .where(eq(schema.cmsEntry.id, data.id))
        .limit(1)

      if (existingRows.length === 0) {
        throw new CmsEntryError('内容不存在', 'NOT_FOUND', 404)
      }
      const existing = existingRows[0]

      const slug =
        normalizeOptionalEntryText(data.slug) ?? slugifyEntryTitle(data.title)
      const categoryId = normalizeOptionalEntryText(data.categoryId)
      const coverAssetId = normalizeOptionalEntryText(data.coverAssetId)
      const tagIds = Array.from(new Set(data.tagIds ?? []))

      await Promise.all([
        ensureUniqueTypeSlug(data.type, slug, data.id),
        validateReferences({ categoryId, coverAssetId, tagIds }),
      ])

      const publishedAt = resolvePublishedAt(
        data.status,
        data.publishedAt,
        existing.publishedAt,
      )

      try {
        await db
          .update(schema.cmsEntry)
          .set({
            type: data.type,
            title: data.title,
            slug,
            excerpt: normalizeOptionalEntryText(data.excerpt),
            content: data.content,
            status: data.status,
            publishedAt,
            categoryId,
            coverAssetId,
            metaTitle: normalizeOptionalEntryText(data.metaTitle),
            metaDescription: normalizeOptionalEntryText(data.metaDescription),
            updatedAt: new Date(),
          })
          .where(eq(schema.cmsEntry.id, data.id))
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw formatUniqueSlugError(data.type, slug)
        }
        throw error
      }

      await syncEntryTags(data.id, tagIds)
      return this.getEntryById(data.id)
    },

    async deleteEntry(
      rawInput: DeleteCmsEntryInput,
    ): Promise<DeleteCmsEntryResult> {
      const parsed = deleteCmsEntryPayloadSchema.safeParse(rawInput)
      if (!parsed.success) {
        throw new CmsEntryError('内容 ID 无效', 'BAD_REQUEST', 400)
      }

      const existing = await db
        .select({ id: schema.cmsEntry.id })
        .from(schema.cmsEntry)
        .where(eq(schema.cmsEntry.id, parsed.data.id))
        .limit(1)

      if (existing.length === 0) {
        throw new CmsEntryError('内容不存在', 'NOT_FOUND', 404)
      }

      await db
        .delete(schema.cmsEntry)
        .where(eq(schema.cmsEntry.id, parsed.data.id))

      return {
        deleted: true,
        id: parsed.data.id,
      }
    },
  }
}
