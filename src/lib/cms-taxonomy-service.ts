import { and, asc, desc, eq, ne } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '../db/schema.ts'
import type { AppDatabase } from './role-service.ts'
import {
  createCategoryPayloadSchema,
  createTagPayloadSchema,
  deleteTaxonomyPayloadSchema,
  normalizeOptionalTaxonomyText,
  slugifyTaxonomyName,
  updateCategoryPayloadSchema,
  updateTagPayloadSchema,
} from './cms-taxonomy-validation.ts'

type QueryableDb = BaseSQLiteDatabase<'async', unknown, typeof schema>

export type CmsTaxonomyErrorCode = 'BAD_REQUEST' | 'NOT_FOUND' | 'CONFLICT'

export class CmsTaxonomyError extends Error {
  readonly code: CmsTaxonomyErrorCode
  readonly status: 400 | 404 | 409

  constructor(
    message: string,
    code: CmsTaxonomyErrorCode,
    status: 400 | 404 | 409,
  ) {
    super(message)
    this.name = 'CmsTaxonomyError'
    this.code = code
    this.status = status
  }
}

export interface CmsCategoryRecord {
  id: string
  name: string
  slug: string
  description: string | null
  createdAt: string
  updatedAt: string
}

export interface CmsTagRecord {
  id: string
  name: string
  slug: string
  createdAt: string
  updatedAt: string
}

export interface CreateCategoryInput {
  name: string
  slug?: string | null
  description?: string | null
}

export interface UpdateCategoryInput {
  id: string
  name: string
  slug?: string | null
  description?: string | null
}

export interface CreateTagInput {
  name: string
  slug?: string | null
}

export interface UpdateTagInput {
  id: string
  name: string
  slug?: string | null
}

export interface DeleteTaxonomyInput {
  id: string
}

export interface DeleteTaxonomyResult {
  deleted: true
  id: string
}

function serializeCategory(
  row: typeof schema.cmsCategory.$inferSelect,
): CmsCategoryRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function serializeTag(row: typeof schema.cmsTag.$inferSelect): CmsTagRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function createCmsTaxonomyService(database: AppDatabase) {
  const db = database as unknown as QueryableDb

  async function ensureUniqueTaxonomyFields(params: {
    table: typeof schema.cmsCategory | typeof schema.cmsTag
    label: string
    name: string
    slug: string
    excludeId?: string
  }): Promise<void> {
    const { table, label, name, slug, excludeId } = params

    const nameCondition = excludeId
      ? and(eq(table.name, name), ne(table.id, excludeId))
      : eq(table.name, name)
    const existingByName = await db
      .select({ id: table.id })
      .from(table)
      .where(nameCondition)
      .limit(1)
    if (existingByName.length > 0) {
      throw new CmsTaxonomyError(`${label}名称已存在`, 'CONFLICT', 409)
    }

    const slugCondition = excludeId
      ? and(eq(table.slug, slug), ne(table.id, excludeId))
      : eq(table.slug, slug)
    const existingBySlug = await db
      .select({ id: table.id })
      .from(table)
      .where(slugCondition)
      .limit(1)
    if (existingBySlug.length > 0) {
      throw new CmsTaxonomyError(`${label} Slug 已存在`, 'CONFLICT', 409)
    }
  }

  async function listCategories(): Promise<Array<CmsCategoryRecord>> {
    const rows = await db
      .select()
      .from(schema.cmsCategory)
      .orderBy(desc(schema.cmsCategory.createdAt), asc(schema.cmsCategory.name))
    return rows.map(serializeCategory)
  }

  async function createCategory(
    input: CreateCategoryInput,
  ): Promise<CmsCategoryRecord> {
    const parsed = createCategoryPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new CmsTaxonomyError(
        parsed.error.issues[0]?.message ?? '分类信息无效',
        'BAD_REQUEST',
        400,
      )
    }

    const name = parsed.data.name
    const explicitSlug = normalizeOptionalTaxonomyText(parsed.data.slug)
    const slug = explicitSlug ?? slugifyTaxonomyName(name)
    const description = normalizeOptionalTaxonomyText(parsed.data.description)

    await ensureUniqueTaxonomyFields({
      table: schema.cmsCategory,
      label: '分类',
      name,
      slug,
    })

    const now = new Date()
    const [created] = await db
      .insert(schema.cmsCategory)
      .values({
        id: crypto.randomUUID(),
        name,
        slug,
        description,
        createdAt: now,
        updatedAt: now,
      })
      .returning()

    return serializeCategory(created)
  }

  async function updateCategory(
    input: UpdateCategoryInput,
  ): Promise<CmsCategoryRecord> {
    const parsed = updateCategoryPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new CmsTaxonomyError(
        parsed.error.issues[0]?.message ?? '分类信息无效',
        'BAD_REQUEST',
        400,
      )
    }

    const existingRows = await db
      .select()
      .from(schema.cmsCategory)
      .where(eq(schema.cmsCategory.id, parsed.data.id))
      .limit(1)
    const existing = existingRows.at(0)
    if (!existing) {
      throw new CmsTaxonomyError('分类不存在', 'NOT_FOUND', 404)
    }

    const name = parsed.data.name
    const slug =
      parsed.data.slug === undefined
        ? existing.slug
        : (normalizeOptionalTaxonomyText(parsed.data.slug) ??
          slugifyTaxonomyName(name))
    const description =
      parsed.data.description === undefined
        ? existing.description
        : normalizeOptionalTaxonomyText(parsed.data.description)

    await ensureUniqueTaxonomyFields({
      table: schema.cmsCategory,
      label: '分类',
      name,
      slug,
      excludeId: existing.id,
    })

    const [updated] = await db
      .update(schema.cmsCategory)
      .set({
        name,
        slug,
        description,
        updatedAt: new Date(),
      })
      .where(eq(schema.cmsCategory.id, existing.id))
      .returning()

    return serializeCategory(updated)
  }

  async function deleteCategory(
    input: DeleteTaxonomyInput,
  ): Promise<DeleteTaxonomyResult> {
    const parsed = deleteTaxonomyPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new CmsTaxonomyError(
        parsed.error.issues[0]?.message ?? '分类 ID 无效',
        'BAD_REQUEST',
        400,
      )
    }

    const existingRows = await db
      .select({ id: schema.cmsCategory.id })
      .from(schema.cmsCategory)
      .where(eq(schema.cmsCategory.id, parsed.data.id))
      .limit(1)
    const existing = existingRows.at(0)
    if (!existing) {
      throw new CmsTaxonomyError('分类不存在', 'NOT_FOUND', 404)
    }

    await db
      .update(schema.cmsEntry)
      .set({ categoryId: null })
      .where(eq(schema.cmsEntry.categoryId, existing.id))

    await db
      .delete(schema.cmsCategory)
      .where(eq(schema.cmsCategory.id, existing.id))

    return { deleted: true, id: existing.id }
  }

  async function listTags(): Promise<Array<CmsTagRecord>> {
    const rows = await db
      .select()
      .from(schema.cmsTag)
      .orderBy(desc(schema.cmsTag.createdAt), asc(schema.cmsTag.name))
    return rows.map(serializeTag)
  }

  async function createTag(input: CreateTagInput): Promise<CmsTagRecord> {
    const parsed = createTagPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new CmsTaxonomyError(
        parsed.error.issues[0]?.message ?? '标签信息无效',
        'BAD_REQUEST',
        400,
      )
    }

    const name = parsed.data.name
    const explicitSlug = normalizeOptionalTaxonomyText(parsed.data.slug)
    const slug = explicitSlug ?? slugifyTaxonomyName(name)

    await ensureUniqueTaxonomyFields({
      table: schema.cmsTag,
      label: '标签',
      name,
      slug,
    })

    const now = new Date()
    const [created] = await db
      .insert(schema.cmsTag)
      .values({
        id: crypto.randomUUID(),
        name,
        slug,
        createdAt: now,
        updatedAt: now,
      })
      .returning()

    return serializeTag(created)
  }

  async function updateTag(input: UpdateTagInput): Promise<CmsTagRecord> {
    const parsed = updateTagPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new CmsTaxonomyError(
        parsed.error.issues[0]?.message ?? '标签信息无效',
        'BAD_REQUEST',
        400,
      )
    }

    const existingRows = await db
      .select()
      .from(schema.cmsTag)
      .where(eq(schema.cmsTag.id, parsed.data.id))
      .limit(1)
    const existing = existingRows.at(0)
    if (!existing) {
      throw new CmsTaxonomyError('标签不存在', 'NOT_FOUND', 404)
    }

    const name = parsed.data.name
    const slug =
      parsed.data.slug === undefined
        ? existing.slug
        : (normalizeOptionalTaxonomyText(parsed.data.slug) ??
          slugifyTaxonomyName(name))

    await ensureUniqueTaxonomyFields({
      table: schema.cmsTag,
      label: '标签',
      name,
      slug,
      excludeId: existing.id,
    })

    const [updated] = await db
      .update(schema.cmsTag)
      .set({
        name,
        slug,
        updatedAt: new Date(),
      })
      .where(eq(schema.cmsTag.id, existing.id))
      .returning()

    return serializeTag(updated)
  }

  async function deleteTag(
    input: DeleteTaxonomyInput,
  ): Promise<DeleteTaxonomyResult> {
    const parsed = deleteTaxonomyPayloadSchema.safeParse(input)
    if (!parsed.success) {
      throw new CmsTaxonomyError(
        parsed.error.issues[0]?.message ?? '标签 ID 无效',
        'BAD_REQUEST',
        400,
      )
    }

    const existingRows = await db
      .select({ id: schema.cmsTag.id })
      .from(schema.cmsTag)
      .where(eq(schema.cmsTag.id, parsed.data.id))
      .limit(1)
    const existing = existingRows.at(0)
    if (!existing) {
      throw new CmsTaxonomyError('标签不存在', 'NOT_FOUND', 404)
    }

    await db
      .delete(schema.cmsEntryTag)
      .where(eq(schema.cmsEntryTag.tagId, existing.id))

    await db.delete(schema.cmsTag).where(eq(schema.cmsTag.id, existing.id))

    return { deleted: true, id: existing.id }
  }

  return {
    listCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    listTags,
    createTag,
    updateTag,
    deleteTag,
  }
}
