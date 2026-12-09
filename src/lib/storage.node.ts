import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { Readable } from 'node:stream'

import {
  buildObjectAccessUrl,
  generatePresignedUrl,
  normalizeStorageKey,
  verifySignedProxyRequest,
} from '#/lib/storage-shared'
import type {
  CreatePresignedUrlOptions,
  ObjectVisibility,
  PresignedUrlResult,
  StoredObject,
  StoredObjectMeta,
  UploadBody,
  UploadObjectOptions,
  UploadedObject,
  VerifyPresignedTokenOptions,
} from '#/lib/storage-shared'

export * from '#/lib/storage-shared'

interface LocalMetaFile {
  contentType?: string
  customMetadata?: Record<string, string>
}

function resolveUploadPath(safeKey: string): string {
  const baseDir = resolve(process.cwd(), process.env.UPLOAD_DIR || '.uploads')
  const target = resolve(baseDir, safeKey)
  const rel = relative(baseDir, target)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error('Invalid object key')
  }
  return target
}

async function readLocalMeta(target: string): Promise<LocalMetaFile> {
  try {
    const rawMeta = await readFile(`${target}.meta.json`, 'utf8')
    return JSON.parse(rawMeta) as LocalMetaFile
  } catch {
    return {}
  }
}

async function toUint8Array(body: UploadBody): Promise<Uint8Array> {
  if (typeof body === 'string') {
    return new TextEncoder().encode(body)
  }
  if (body instanceof ArrayBuffer) {
    return new Uint8Array(body)
  }
  if (ArrayBuffer.isView(body)) {
    return new Uint8Array(body.buffer, body.byteOffset, body.byteLength)
  }
  if (body instanceof Blob) {
    return new Uint8Array(await body.arrayBuffer())
  }
  const response = new Response(body)
  return new Uint8Array(await response.arrayBuffer())
}

export function getObjectUrl(
  key: string,
  visibility: ObjectVisibility = 'public',
): string {
  return buildObjectAccessUrl(key, visibility, process.env.R2_PUBLIC_URL)
}

export async function uploadObject(
  key: string,
  body: UploadBody,
  options?: UploadObjectOptions,
): Promise<UploadedObject> {
  const safeKey = normalizeStorageKey(key)
  if (!safeKey) {
    throw new Error('Invalid object key')
  }

  const target = resolveUploadPath(safeKey)
  await mkdir(dirname(target), { recursive: true })

  const bytes = await toUint8Array(body)
  await writeFile(target, bytes)
  await writeFile(
    `${target}.meta.json`,
    JSON.stringify({
      contentType: options?.contentType,
      customMetadata: options?.customMetadata,
    }),
  )

  const etag = `"${createHash('md5').update(bytes).digest('hex')}"`
  return {
    key: safeKey,
    size: bytes.byteLength,
    etag,
  }
}

export async function getObjectMeta(
  key: string,
): Promise<StoredObjectMeta | null> {
  const safeKey = normalizeStorageKey(key)
  if (!safeKey) return null

  const target = resolveUploadPath(safeKey)
  let info
  try {
    info = await stat(target)
  } catch {
    return null
  }
  if (!info.isFile()) return null

  const meta = await readLocalMeta(target)
  return {
    key: safeKey,
    size: info.size,
    etag: `"${info.size}-${Math.trunc(info.mtimeMs)}"`,
    contentType: meta.contentType,
    customMetadata: meta.customMetadata,
  }
}

export async function getObject(key: string): Promise<StoredObject | null> {
  const safeKey = normalizeStorageKey(key)
  if (!safeKey) return null

  const target = resolveUploadPath(safeKey)
  let info
  try {
    info = await stat(target)
  } catch {
    return null
  }
  if (!info.isFile()) return null

  const meta = await readLocalMeta(target)
  const stream = Readable.toWeb(
    createReadStream(target),
  ) as ReadableStream<Uint8Array>

  return {
    key: safeKey,
    body: stream,
    size: info.size,
    etag: `"${info.size}-${Math.trunc(info.mtimeMs)}"`,
    contentType: meta.contentType,
    customMetadata: meta.customMetadata,
  }
}

export async function deleteObject(key: string): Promise<void> {
  const safeKey = normalizeStorageKey(key)
  if (!safeKey) return

  const target = resolveUploadPath(safeKey)
  await rm(target, { force: true })
  await rm(`${target}.meta.json`, { force: true })
}

export function getCachedFileResponse(
  _request: Request,
): Promise<Response | null> {
  return Promise.resolve(null)
}

export function cacheFileResponse(
  _request: Request,
  _response: Response,
): void {}

export function invalidateCachedFile(_requestUrl: string): Promise<void> {
  return Promise.resolve()
}

export function createPresignedUrl(
  options: CreatePresignedUrlOptions,
): Promise<PresignedUrlResult> {
  return generatePresignedUrl({
    ...options,
    publicBaseUrl: process.env.R2_PUBLIC_URL,
    signingSecret:
      process.env.STORAGE_SIGNING_SECRET || process.env.BETTER_AUTH_SECRET,
    r2S3Config: {
      accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
      bucketName: process.env.CLOUDFLARE_R2_BUCKET_NAME || 'flash-uploads',
      accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY,
      endpoint: process.env.CLOUDFLARE_R2_S3_ENDPOINT,
    },
  })
}

export function verifyPresignedProxyRequest(
  options: VerifyPresignedTokenOptions,
): Promise<{ valid: boolean; reason?: string }> {
  return verifySignedProxyRequest({
    ...options,
    signingSecret:
      process.env.STORAGE_SIGNING_SECRET || process.env.BETTER_AUTH_SECRET,
  })
}
