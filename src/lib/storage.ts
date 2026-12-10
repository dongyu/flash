import { getExecutionContext, getWorkerEnv } from '#/lib/cf-env'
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

type WorkerStorageEnv = Cloudflare.Env & {
  R2_PUBLIC_URL?: string
  CLOUDFLARE_ACCOUNT_ID?: string
  CLOUDFLARE_R2_BUCKET_NAME?: string
  CLOUDFLARE_R2_ACCESS_KEY_ID?: string
  CLOUDFLARE_R2_SECRET_ACCESS_KEY?: string
  CLOUDFLARE_R2_S3_ENDPOINT?: string
  STORAGE_SIGNING_SECRET?: string
  BETTER_AUTH_SECRET?: string
}

function readEnvVar(name: keyof WorkerStorageEnv & string): string | undefined {
  const env = getWorkerEnv() as WorkerStorageEnv
  const fromWorker = env[name]
  if (typeof fromWorker === 'string' && fromWorker.length > 0) {
    return fromWorker
  }
  if (typeof process !== 'undefined') {
    const fromProcess = process.env[name]
    if (typeof fromProcess === 'string' && fromProcess.length > 0) {
      return fromProcess
    }
  }
  return undefined
}

function getDefaultCache(): Cache | undefined {
  if (typeof caches === 'undefined') return undefined
  return (caches as CacheStorage & { default?: Cache }).default
}

export function getStoragePublicUrl(): string | undefined {
  return readEnvVar('R2_PUBLIC_URL')
}

export function getObjectUrl(
  key: string,
  visibility: ObjectVisibility = 'public',
): string {
  return buildObjectAccessUrl(key, visibility, getStoragePublicUrl())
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

  const bucket = getWorkerEnv().R2
  const result = await bucket.put(safeKey, body, {
    httpMetadata: options?.contentType
      ? { contentType: options.contentType }
      : undefined,
    customMetadata: options?.customMetadata,
  })

  return {
    key: result.key,
    size: result.size,
    etag: result.httpEtag,
  }
}

export async function getObjectMeta(
  key: string,
): Promise<StoredObjectMeta | null> {
  const safeKey = normalizeStorageKey(key)
  if (!safeKey) return null

  const object = await getWorkerEnv().R2.head(safeKey)
  if (!object) return null

  return {
    key: object.key,
    size: object.size,
    etag: object.httpEtag,
    contentType: object.httpMetadata?.contentType,
    customMetadata: object.customMetadata,
  }
}

export async function getObject(key: string): Promise<StoredObject | null> {
  const safeKey = normalizeStorageKey(key)
  if (!safeKey) return null

  const object = await getWorkerEnv().R2.get(safeKey)
  if (!object) return null

  return {
    key: object.key,
    body: object.body as ReadableStream<Uint8Array>,
    size: object.size,
    etag: object.httpEtag,
    contentType: object.httpMetadata?.contentType,
    customMetadata: object.customMetadata,
  }
}

export async function deleteObject(key: string): Promise<void> {
  const safeKey = normalizeStorageKey(key)
  if (!safeKey) return
  await getWorkerEnv().R2.delete(safeKey)
}

export async function getCachedFileResponse(
  request: Request,
): Promise<Response | null> {
  const cache = getDefaultCache()
  if (!cache) return null
  const cacheRequest = new Request(request.url, { method: 'GET' })
  const cached = await cache.match(cacheRequest)
  if (!cached) return null
  const response = new Response(cached.body, cached)
  response.headers.set('x-storage-cache', 'HIT')
  return response
}

export function cacheFileResponse(request: Request, response: Response): void {
  const cache = getDefaultCache()
  if (!cache) return
  const cacheRequest = new Request(request.url, { method: 'GET' })
  const promise = cache.put(cacheRequest, response.clone())
  const ctx = getExecutionContext()
  if (ctx) {
    ctx.waitUntil(promise)
  } else {
    void promise
  }
}

export async function invalidateCachedFile(requestUrl: string): Promise<void> {
  const cache = getDefaultCache()
  if (!cache) return
  await cache.delete(new Request(requestUrl, { method: 'GET' }))
}

export function createPresignedUrl(
  options: CreatePresignedUrlOptions,
): Promise<PresignedUrlResult> {
  return generatePresignedUrl({
    ...options,
    publicBaseUrl: readEnvVar('R2_PUBLIC_URL'),
    signingSecret:
      readEnvVar('STORAGE_SIGNING_SECRET') ?? readEnvVar('BETTER_AUTH_SECRET'),
    r2S3Config: {
      accountId: readEnvVar('CLOUDFLARE_ACCOUNT_ID'),
      bucketName: readEnvVar('CLOUDFLARE_R2_BUCKET_NAME') || 'flash-uploads',
      accessKeyId: readEnvVar('CLOUDFLARE_R2_ACCESS_KEY_ID'),
      secretAccessKey: readEnvVar('CLOUDFLARE_R2_SECRET_ACCESS_KEY'),
      endpoint: readEnvVar('CLOUDFLARE_R2_S3_ENDPOINT'),
    },
  })
}

export function verifyPresignedProxyRequest(
  options: VerifyPresignedTokenOptions,
): Promise<{ valid: boolean; reason?: string }> {
  return verifySignedProxyRequest({
    ...options,
    signingSecret:
      readEnvVar('STORAGE_SIGNING_SECRET') ?? readEnvVar('BETTER_AUTH_SECRET'),
  })
}
