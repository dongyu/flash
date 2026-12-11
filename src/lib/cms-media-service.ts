import { and, count, desc, eq, like, or } from 'drizzle-orm'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'

import * as schema from '#/db/schema'
import {
  CMS_MEDIA_MAX_BYTES,
  isAcceptedMediaMimeType,
  normalizeMediaMimeType,
} from '#/lib/cms-media-validation'
import type { MediaTypeFilter } from '#/lib/cms-media-validation'
import type { AppDatabase } from '#/lib/role-service'
import { buildObjectAccessUrl, buildObjectKey } from '#/lib/storage-shared'
import type {
  ObjectVisibility,
  UploadBody,
  UploadObjectOptions,
  UploadedObject,
} from '#/lib/storage-shared'

export const DEFAULT_MEDIA_PAGE_SIZE = 24

export type CmsMediaErrorCode = 'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT'

export interface MediaReferencingEntry {
  id: string
  title: string
  type: string
}

export class CmsMediaError extends Error {
  readonly code: CmsMediaErrorCode
  readonly status: 400 | 404 | 409
  readonly referenceCount?: number
  readonly referencingEntries?: Array<MediaReferencingEntry>

  constructor(
    message: string,
    code: CmsMediaErrorCode,
    status: 400 | 404 | 409,
    options?: {
      referenceCount?: number
      referencingEntries?: Array<MediaReferencingEntry>
    },
  ) {
    super(message)
    this.name = 'CmsMediaError'
    this.code = code
    this.status = status
    this.referenceCount = options?.referenceCount
    this.referencingEntries = options?.referencingEntries
  }
}

export interface MediaAssetItem {
  id: string
  storageKey: string
  url: string
  filename: string
  mimeType: string
  size: number
  alt: string | null
  uploadedById: string | null
  createdAt: string
}

export interface UploadMediaAssetInput {
  filename: string
  mimeType: string
  size: number
  body: ArrayBuffer | Uint8Array
  alt?: string | null
  uploadedById?: string | null
}

export interface ListMediaAssetsQuery {
  search?: string
  type?: MediaTypeFilter
  page?: number
  pageSize?: number
}

export interface ListMediaAssetsResult {
  items: Array<MediaAssetItem>
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface DeleteMediaAssetResult {
  deleted: true
  id: string
}

export interface CmsMediaServiceDeps {
  uploadStorageObject?: (
    key: string,
    body: UploadBody,
    options?: UploadObjectOptions,
  ) => Promise<UploadedObject>
  deleteStorageObject?: (key: string) => Promise<void>
  getStorageObjectUrl?: (
    key: string,
    visibility?: ObjectVisibility,
  ) => string
  publicBaseUrl?: string
}

type QueryableCmsDb = BaseSQLiteDatabase<'async', unknown, typeof schema>

function toMediaAssetItem(
  row: typeof schema.mediaAsset.$inferSelect,
): MediaAssetItem {
  return {
    id: row.id,
    storageKey: row.storageKey,
    url: row.url,
    filename: row.filename,
    mimeType: row.mimeType,
    size: row.size,
    alt: row.alt ?? null,
    uploadedById: row.uploadedById ?? null,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : new Date(row.createdAt).toISOString(),
  }
}

function escapeLikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')
}

export function createCmsMediaService(
  database: AppDatabase,
  deps: CmsMediaServiceDeps = {},
) {
  const db = database as unknown as QueryableCmsDb

  const resolveUrl =
    deps.getStorageObjectUrl ??
    ((key: string, visibility: ObjectVisibility = 'public') =>
      buildObjectAccessUrl(key, visibility, deps.publicBaseUrl))

  return {
    async uploadMediaAsset(
      input: UploadMediaAssetInput,
    ): Promise<MediaAssetItem> {
      const filename = input.filename.trim()
      if (!filename) {
        throw new CmsMediaError('文件名不能为空', 'VALIDATION_ERROR', 400)
      }

      const normalizedMimeType = normalizeMediaMimeType(input.mimeType)
      if (!isAcceptedMediaMimeType(normalizedMimeType)) {
        throw new CmsMediaError(
          '仅支持图片（image/*）、PDF（application/pdf）和 MP4 视频（video/mp4）',
          'VALIDATION_ERROR',
          400,
        )
      }

      const actualSize =
        input.size > 0 ? input.size : input.body.byteLength
      if (actualSize <= 0 || input.body.byteLength <= 0) {
        throw new CmsMediaError('文件内容不能为空', 'VALIDATION_ERROR', 400)
      }
      if (
        actualSize > CMS_MEDIA_MAX_BYTES ||
        input.body.byteLength > CMS_MEDIA_MAX_BYTES
      ) {
        throw new CmsMediaError('文件大小不能超过 50MB', 'VALIDATION_ERROR', 400)
      }

      const storageKey = buildObjectKey(filename, {
        prefix: 'cms',
        visibility: 'public',
      })

      if (!deps.uploadStorageObject) {
        throw new CmsMediaError(
          '存储服务未配置',
          'VALIDATION_ERROR',
          400,
        )
      }

      const uploaded = await deps.uploadStorageObject(storageKey, input.body, {
        contentType: normalizedMimeType,
        customMetadata: { visibility: 'public' },
      })

      const url = resolveUrl(uploaded.key, 'public')
      const id = crypto.randomUUID()
      const alt = input.alt?.trim() ? input.alt.trim() : null

      const [inserted] = await db
        .insert(schema.mediaAsset)
        .values({
          id,
          storageKey: uploaded.key,
          url,
          filename,
          mimeType: normalizedMimeType,
          size: uploaded.size,
          alt,
          uploadedById: input.uploadedById ?? null,
        })
        .returning()

      return toMediaAssetItem(inserted)
    },

    async listMediaAssets(
      query: ListMediaAssetsQuery = {},
    ): Promise<ListMediaAssetsResult> {
      const page = Math.max(1, Math.trunc(query.page ?? 1))
      const pageSize = Math.min(
        100,
        Math.max(1, Math.trunc(query.pageSize ?? DEFAULT_MEDIA_PAGE_SIZE)),
      )
      const search = query.search?.trim()
      const type = query.type && query.type !== 'all' ? query.type : undefined

      const filters = []
      if (search) {
        const pattern = `%${escapeLikePattern(search)}%`
        filters.push(
          or(
            like(schema.mediaAsset.filename, pattern),
            like(schema.mediaAsset.alt, pattern),
          ),
        )
      }

      if (type === 'image') {
        filters.push(like(schema.mediaAsset.mimeType, 'image/%'))
      } else if (type === 'pdf') {
        filters.push(eq(schema.mediaAsset.mimeType, 'application/pdf'))
      } else if (type === 'video') {
        filters.push(eq(schema.mediaAsset.mimeType, 'video/mp4'))
      }

      const whereClause = filters.length > 0 ? and(...filters) : undefined

      const totalRows = await db
        .select({ total: count() })
        .from(schema.mediaAsset)
        .where(whereClause)

      const total = Number(totalRows.at(0)?.total ?? 0)
      const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize)
      const offset = (page - 1) * pageSize

      const rows = await db
        .select()
        .from(schema.mediaAsset)
        .where(whereClause)
        .orderBy(desc(schema.mediaAsset.createdAt), desc(schema.mediaAsset.id))
        .limit(pageSize)
        .offset(offset)

      return {
        items: rows.map(toMediaAssetItem),
        total,
        page,
        pageSize,
        totalPages,
      }
    },

    async getMediaAssetById(id: string): Promise<MediaAssetItem | null> {
      const rows = await db
        .select()
        .from(schema.mediaAsset)
        .where(eq(schema.mediaAsset.id, id))
        .limit(1)
      const row = rows.at(0)
      return row ? toMediaAssetItem(row) : null
    },

    async deleteMediaAsset(id: string): Promise<DeleteMediaAssetResult> {
      const assets = await db
        .select()
        .from(schema.mediaAsset)
        .where(eq(schema.mediaAsset.id, id))
        .limit(1)
      const asset = assets.at(0)

      if (!asset) {
        throw new CmsMediaError('媒体资源不存在', 'NOT_FOUND', 404)
      }

      const coverMatches = await db
        .select({
          id: schema.cmsEntry.id,
          title: schema.cmsEntry.title,
          type: schema.cmsEntry.type,
        })
        .from(schema.cmsEntry)
        .where(eq(schema.cmsEntry.coverAssetId, asset.id))

      const contentCandidates = await db
        .select({
          id: schema.cmsEntry.id,
          title: schema.cmsEntry.title,
          type: schema.cmsEntry.type,
          content: schema.cmsEntry.content,
        })
        .from(schema.cmsEntry)
        .where(
          or(
            like(schema.cmsEntry.content, `%${escapeLikePattern(asset.storageKey)}%`),
            like(schema.cmsEntry.content, `%${escapeLikePattern(asset.url)}%`),
          ),
        )

      const referencingMap = new Map<string, MediaReferencingEntry>()
      for (const entry of coverMatches) {
        referencingMap.set(entry.id, entry)
      }
      for (const entry of contentCandidates) {
        if (
          entry.content.includes(asset.storageKey) ||
          entry.content.includes(asset.url)
        ) {
          referencingMap.set(entry.id, {
            id: entry.id,
            title: entry.title,
            type: entry.type,
          })
        }
      }

      if (referencingMap.size > 0) {
        const referencingEntries = Array.from(referencingMap.values())
        const previewTitles = referencingEntries
          .slice(0, 3)
          .map((entry) => `「${entry.title}」`)
          .join('、')
        const suffix =
          referencingEntries.length > 3
            ? ` 等 ${referencingEntries.length} 篇`
            : ''
        throw new CmsMediaError(
          `该媒体资源正被 ${referencingEntries.length} 篇内容引用（${previewTitles}${suffix}），无法删除`,
          'CONFLICT',
          409,
          {
            referenceCount: referencingEntries.length,
            referencingEntries,
          },
        )
      }

      await db
        .delete(schema.mediaAsset)
        .where(eq(schema.mediaAsset.id, asset.id))

      if (deps.deleteStorageObject) {
        await deps.deleteStorageObject(asset.storageKey)
      }

      return {
        deleted: true,
        id: asset.id,
      }
    },
  }
}
