export type ObjectVisibility = 'public' | 'private'

export type UploadBody =
  ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string | Blob

export interface UploadedObject {
  key: string
  size: number
  etag: string
}

export interface StoredObjectMeta {
  key: string
  size: number
  etag: string
  contentType?: string
  customMetadata?: Record<string, string>
}

export interface StoredObject extends StoredObjectMeta {
  body: ReadableStream<Uint8Array>
}

export interface UploadObjectOptions {
  contentType?: string
  customMetadata?: Record<string, string>
}

export type PresignOperation = 'upload' | 'download'

export interface CreatePresignedUrlOptions {
  key: string
  operation: PresignOperation
  requestUrl: string
  visibility?: ObjectVisibility
  contentType?: string
  expiresInSeconds?: number
}

export interface PresignedUrlResult {
  mode: 'r2-s3' | 'signed-proxy'
  method: 'PUT' | 'GET'
  key: string
  url: string
  accessUrl: string
  expiresAt: string
}

export interface VerifyPresignedTokenOptions {
  key: string
  operation: PresignOperation
  expires: string | null
  visibility: string | null
  contentType: string | null
  signature: string | null
  requestUrl: string
}

export interface R2S3Config {
  accountId: string
  bucketName: string
  accessKeyId: string
  secretAccessKey: string
  endpoint?: string
}

const DEFAULT_PRESIGN_EXPIRES_SECONDS = 900
const MAX_PRESIGN_EXPIRES_SECONDS = 7 * 24 * 60 * 60
const TEXT_ENCODER = new TextEncoder()
let fallbackDevSecret: string | undefined

export function normalizeStorageKey(rawKey: string): string {
  const segments = rawKey
    .replaceAll('\\', '/')
    .split('/')
    .map((segment) => segment.trim())
    .filter(
      (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
    )
  return segments.join('/')
}

export function decodeStorageKeyParam(splat: string | undefined): string {
  if (!splat) return ''
  try {
    return normalizeStorageKey(decodeURIComponent(splat))
  } catch {
    return normalizeStorageKey(splat)
  }
}

export function buildStoredObjectHeaders(
  object: StoredObjectMeta,
  options: {
    requestUrl: string
    cacheControl: string
    cacheStatus?: string
  },
): Headers {
  const headers = new Headers()
  headers.set('content-type', object.contentType || 'application/octet-stream')
  headers.set('content-length', String(object.size))
  headers.set('etag', object.etag)
  headers.set('cache-control', options.cacheControl)
  if (options.cacheStatus) {
    headers.set('x-storage-cache', options.cacheStatus)
  }

  const url = new URL(options.requestUrl)
  if (url.searchParams.get('download') === '1') {
    const filename = object.key.split('/').pop() || 'file'
    headers.set(
      'content-disposition',
      `attachment; filename="${encodeURIComponent(filename)}"`,
    )
  }
  return headers
}

export function encodeObjectPath(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/')
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? 'file'
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_')
  return cleaned || 'file'
}

export function resolveVisibility(
  rawVisibility: string | null | undefined,
  keyOrPrefix?: string,
): ObjectVisibility {
  if (rawVisibility === 'private') return 'private'
  if (rawVisibility === 'public') return 'public'
  const normalized = keyOrPrefix ? normalizeStorageKey(keyOrPrefix) : ''
  return normalized === 'private' || normalized.startsWith('private/')
    ? 'private'
    : 'public'
}

export function buildObjectKey(
  rawFilename: string,
  options?: {
    customKey?: string
    prefix?: string
    visibility?: ObjectVisibility
  },
): string {
  const visibility = options?.visibility ?? 'public'
  if (options?.customKey) {
    const safe = normalizeStorageKey(options.customKey)
    if (safe) {
      if (visibility === 'private' && !safe.startsWith('private/')) {
        return `private/${safe}`
      }
      return safe
    }
  }

  const defaultPrefix = visibility === 'private' ? 'private' : 'uploads'
  const safePrefix = normalizeStorageKey(options?.prefix || defaultPrefix)
  const resolvedPrefix =
    visibility === 'private' &&
    safePrefix &&
    safePrefix !== 'private' &&
    !safePrefix.startsWith('private/')
      ? `private/${safePrefix}`
      : safePrefix || defaultPrefix

  const safeName = sanitizeFileName(rawFilename)
  return `${resolvedPrefix}/${Date.now()}-${crypto.randomUUID()}-${safeName}`
}

export function isPrivateObject(
  key: string,
  customMetadata?: Record<string, string>,
): boolean {
  if (customMetadata?.visibility === 'private') return true
  const safeKey = normalizeStorageKey(key)
  return safeKey === 'private' || safeKey.startsWith('private/')
}

export function buildObjectAccessUrl(
  key: string,
  visibility: ObjectVisibility,
  publicBaseUrl?: string,
): string {
  const encoded = encodeObjectPath(key)
  if (visibility === 'public' && publicBaseUrl) {
    return `${publicBaseUrl.replace(/\/+$/, '')}/${encoded}`
  }
  return `/api/files/${encoded}`
}

export function extractManagedStorageKey(
  accessUrl: string | null | undefined,
  requiredPrefix: string,
  publicBaseUrl?: string,
): string | null {
  if (!accessUrl) return null
  const trimmed = accessUrl.trim()
  if (!trimmed) return null

  const normalizedPrefix = normalizeStorageKey(requiredPrefix)
  const strippedQuery = trimmed.split(/[?#]/)[0] ?? ''

  let rawKey: string | null = null
  if (strippedQuery.startsWith('/api/files/')) {
    rawKey = strippedQuery.slice('/api/files/'.length)
  } else if (
    publicBaseUrl &&
    strippedQuery.startsWith(`${publicBaseUrl.replace(/\/+$/, '')}/`)
  ) {
    const normalizedBase = publicBaseUrl.replace(/\/+$/, '')
    rawKey = strippedQuery.slice(normalizedBase.length + 1)
  } else {
    try {
      const parsed = new URL(strippedQuery)
      if (parsed.pathname.startsWith('/api/files/')) {
        rawKey = parsed.pathname.slice('/api/files/'.length)
      }
    } catch {
      return null
    }
  }

  if (!rawKey) return null
  const decodedKey = decodeStorageKeyParam(rawKey)
  if (!decodedKey) return null
  if (
    normalizedPrefix &&
    decodedKey !== normalizedPrefix &&
    !decodedKey.startsWith(`${normalizedPrefix}/`)
  ) {
    return null
  }
  return decodedKey
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  )
}

function encodeS3Path(bucketName: string, key: string): string {
  const keySegments = key.split('/').map(encodeRfc3986).join('/')
  return `/${encodeRfc3986(bucketName)}/${keySegments}`
}

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = value
      .replaceAll('-', '+')
      .replaceAll('_', '/')
      .padEnd(Math.ceil(value.length / 4) * 4, '=')
    const binary = atob(padded)
    const buffer = new ArrayBuffer(binary.length)
    const bytes = new Uint8Array(buffer)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  } catch {
    return null
  }
}

async function importHmacKey(
  rawSecret: Uint8Array<ArrayBuffer> | string,
): Promise<CryptoKey> {
  const keyData =
    typeof rawSecret === 'string' ? TEXT_ENCODER.encode(rawSecret) : rawSecret
  return crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

async function hmacSha256(
  rawSecret: Uint8Array<ArrayBuffer> | string,
  message: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await importHmacKey(rawSecret)
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    TEXT_ENCODER.encode(message),
  )
  return new Uint8Array(signature)
}

async function sha256Hex(message: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    TEXT_ENCODER.encode(message),
  )
  return toHex(digest)
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '')
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  }
}

function clampExpires(expiresInSeconds?: number): number {
  if (!expiresInSeconds || !Number.isFinite(expiresInSeconds)) {
    return DEFAULT_PRESIGN_EXPIRES_SECONDS
  }
  return Math.min(
    MAX_PRESIGN_EXPIRES_SECONDS,
    Math.max(1, Math.floor(expiresInSeconds)),
  )
}

export async function createR2S3PresignedUrl(
  config: R2S3Config,
  options: {
    key: string
    method: 'PUT' | 'GET'
    expiresInSeconds: number
  },
): Promise<string> {
  const safeKey = normalizeStorageKey(options.key)
  const endpointRaw =
    config.endpoint || `https://${config.accountId}.r2.cloudflarestorage.com`
  const endpointUrl = new URL(endpointRaw)
  const now = new Date()
  const { amzDate, dateStamp } = formatAmzDate(now)
  const region = 'auto'
  const service = 's3'
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
  const canonicalUri = encodeS3Path(config.bucketName, safeKey)

  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(options.expiresInSeconds)],
    ['X-Amz-SignedHeaders', 'host'],
  ]

  const canonicalQuery = queryParams
    .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v)] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&')

  const canonicalRequest = [
    options.method,
    canonicalUri,
    canonicalQuery,
    `host:${endpointUrl.host}`,
    '',
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n')

  const kDate = await hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp)
  const kRegion = await hmacSha256(kDate, region)
  const kService = await hmacSha256(kRegion, service)
  const kSigning = await hmacSha256(kService, 'aws4_request')
  const signature = toHex(await hmacSha256(kSigning, stringToSign))

  return `${endpointUrl.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`
}

function resolveSigningSecret(
  explicitSecret: string | undefined,
  requestUrl: string,
): string {
  if (explicitSecret) return explicitSecret
  const hostname = new URL(requestUrl).hostname
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    fallbackDevSecret ??= crypto.randomUUID()
    return fallbackDevSecret
  }
  throw new Error(
    'Missing STORAGE_SIGNING_SECRET (or BETTER_AUTH_SECRET) for presigned URL signing',
  )
}

function buildLocalPresignPayload(input: {
  operation: PresignOperation
  key: string
  expires: string
  visibility: string
  contentType: string
}): string {
  return [
    input.operation,
    input.key,
    input.expires,
    input.visibility,
    input.contentType,
  ].join('\n')
}

export async function createSignedProxyUrl(options: {
  key: string
  operation: PresignOperation
  requestUrl: string
  visibility: ObjectVisibility
  contentType?: string
  expiresInSeconds: number
  signingSecret?: string
}): Promise<string> {
  const safeKey = normalizeStorageKey(options.key)
  const expiresAtEpoch =
    Math.floor(Date.now() / 1000) + options.expiresInSeconds
  const expires = String(expiresAtEpoch)
  const contentType = options.contentType ?? ''
  const secret = resolveSigningSecret(options.signingSecret, options.requestUrl)
  const payload = buildLocalPresignPayload({
    operation: options.operation,
    key: safeKey,
    expires,
    visibility: options.visibility,
    contentType,
  })
  const signature = toBase64Url(await hmacSha256(secret, payload))
  const baseUrl = new URL(
    `/api/storage/presigned/${encodeObjectPath(safeKey)}`,
    options.requestUrl,
  )
  baseUrl.searchParams.set('op', options.operation)
  baseUrl.searchParams.set('expires', expires)
  baseUrl.searchParams.set('visibility', options.visibility)
  if (contentType) {
    baseUrl.searchParams.set('contentType', contentType)
  }
  baseUrl.searchParams.set('signature', signature)
  return baseUrl.toString()
}

export async function verifySignedProxyRequest(
  options: VerifyPresignedTokenOptions & { signingSecret?: string },
): Promise<{ valid: boolean; reason?: string }> {
  const safeKey = normalizeStorageKey(options.key)
  if (!safeKey || !options.expires || !options.signature) {
    return { valid: false, reason: 'Missing presign parameters' }
  }

  const expiresEpoch = Number(options.expires)
  if (
    !Number.isFinite(expiresEpoch) ||
    expiresEpoch < Math.floor(Date.now() / 1000)
  ) {
    return { valid: false, reason: 'Presigned URL expired' }
  }

  const sigBytes = fromBase64Url(options.signature)
  if (!sigBytes) {
    return { valid: false, reason: 'Invalid presign signature format' }
  }

  const secret = resolveSigningSecret(options.signingSecret, options.requestUrl)
  const hmacKey = await importHmacKey(secret)
  const visibility = options.visibility === 'private' ? 'private' : 'public'
  const payload = buildLocalPresignPayload({
    operation: options.operation,
    key: safeKey,
    expires: options.expires,
    visibility,
    contentType: options.contentType ?? '',
  })

  const ok = await crypto.subtle.verify(
    'HMAC',
    hmacKey,
    sigBytes,
    TEXT_ENCODER.encode(payload),
  )
  return ok ? { valid: true } : { valid: false, reason: 'Invalid signature' }
}

export async function generatePresignedUrl(
  options: CreatePresignedUrlOptions & {
    publicBaseUrl?: string
    signingSecret?: string
    r2S3Config?: Partial<R2S3Config>
  },
): Promise<PresignedUrlResult> {
  const safeKey = normalizeStorageKey(options.key)
  if (!safeKey) {
    throw new Error('Invalid object key')
  }

  const visibility = options.visibility ?? resolveVisibility(undefined, safeKey)
  const expiresInSeconds = clampExpires(options.expiresInSeconds)
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString()
  const method = options.operation === 'upload' ? 'PUT' : 'GET'

  const { accountId, bucketName, accessKeyId, secretAccessKey, endpoint } =
    options.r2S3Config ?? {}

  const url =
    accountId && bucketName && accessKeyId && secretAccessKey
      ? await createR2S3PresignedUrl(
          { accountId, bucketName, accessKeyId, secretAccessKey, endpoint },
          { key: safeKey, method, expiresInSeconds },
        )
      : await createSignedProxyUrl({
          key: safeKey,
          operation: options.operation,
          requestUrl: options.requestUrl,
          visibility,
          contentType: options.contentType,
          expiresInSeconds,
          signingSecret: options.signingSecret,
        })

  const mode =
    accountId && bucketName && accessKeyId && secretAccessKey
      ? 'r2-s3'
      : 'signed-proxy'

  return {
    mode,
    method,
    key: safeKey,
    url,
    accessUrl: buildObjectAccessUrl(safeKey, visibility, options.publicBaseUrl),
    expiresAt,
  }
}
