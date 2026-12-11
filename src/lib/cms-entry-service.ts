import { and, count, desc, eq, inArray } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '#/db/schema'
import type { CmsEntryStatus } from '#/db/schema'
import { buildCmsEntrySearchCondition } from '#/lib/cms-entry-query'
import { sanitizeCmsHtml } from '#/lib/cms-html'
import {
  DEFAULT_CMS_ENTRIES_PAGE_SIZE,
  createCmsEntryPayloadSchema,
  deleteCmsEntryPayloadSchema,
  getCmsEntryPayloadSchema,
  listCmsEntriesPayloadSchema,
  normalizeOptionalEntryText,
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

export interface CmsEntryRecord {
  id: string
  title: string
  content: string
  status: CmsEntryStatus
  categoryId: string | null
  category: CmsEntryCategorySummary | null
  tags: Array<CmsEntryTagSummary>
  authorId: string | null
  author: CmsEntryAuthorSummary | null
  createdAt: string
  updatedAt: string
}

export interface ListCmsEntriesQuery {
  search?: string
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
  title: string
  content?: string
  status?: CmsEntryStatus
  categoryId?: string | null
  tagIds?: Array<string>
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
  const authorIds = Array.from(
    new Set(rows.map((row) => row.authorId).filter((id): id is string => Boolean(id))),
  )

  const [categories, authors, entryTagRows] = await Promise.all([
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
    title: row.title,
    content: row.content,
    status: row.status,
    categoryId: row.categoryId,
    category: row.categoryId ? (categoryMap.get(row.categoryId) ?? null) : null,
    tags: tagsByEntryId.get(row.id) ?? [],
    authorId: row.authorId,
    author: row.authorId ? (authorMap.get(row.authorId) ?? null) : null,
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

  async function syncEntryTags(entryId: string, tagIds: Array<string>) {
    await db
      .delete(schema.cmsEntryTag)
      .where(eq(schema.cmsEntryTag.entryId, entryId))

    if (tagIds.length === 0) {
      return
    }

    const now = new Date()
    await db
      .insert(schema.cmsEntryTag)
      .values(
        tagIds.map((tagId) => ({
          entryId,
          tagId,
          createdAt: now,
        })),
      )
      .onConflictDoNothing()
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
      if (query.status) {
        conditions.push(eq(schema.cmsEntry.status, query.status))
      }
      if (query.categoryId) {
        conditions.push(eq(schema.cmsEntry.categoryId, query.categoryId))
      }
      const searchCondition = buildCmsEntrySearchCondition(query.search)
      if (searchCondition) {
        conditions.push(searchCondition)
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
      const categoryId = normalizeOptionalEntryText(data.categoryId)
      const tagIds = Array.from(new Set(data.tagIds ?? []))

      await validateReferences({ categoryId, tagIds })

      const id = crypto.randomUUID()
      const now = new Date()

      await db.insert(schema.cmsEntry).values({
        id,
        title: data.title,
        content: sanitizeCmsHtml(data.content),
        status: data.status,
        categoryId,
        authorId: options.authorId,
        createdAt: now,
        updatedAt: now,
      })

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
        .select({ id: schema.cmsEntry.id })
        .from(schema.cmsEntry)
        .where(eq(schema.cmsEntry.id, data.id))
        .limit(1)

      if (existingRows.length === 0) {
        throw new CmsEntryError('内容不存在', 'NOT_FOUND', 404)
      }

      const categoryId = normalizeOptionalEntryText(data.categoryId)
      const tagIds = Array.from(new Set(data.tagIds ?? []))

      await validateReferences({ categoryId, tagIds })

      await db
        .update(schema.cmsEntry)
        .set({
          title: data.title,
          content: sanitizeCmsHtml(data.content),
          status: data.status,
          categoryId,
          updatedAt: new Date(),
        })
        .where(eq(schema.cmsEntry.id, data.id))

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
