import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildObjectAccessUrl,
  buildObjectKey,
  buildStoredObjectHeaders,
  createR2S3PresignedUrl,
  createSignedProxyUrl,
  decodeStorageKeyParam,
  encodeObjectPath,
  extractManagedStorageKey,
  generatePresignedUrl,
  isPrivateObject,
  normalizeStorageKey,
  resolveVisibility,
  sanitizeFileName,
  verifySignedProxyRequest,
} from '#/lib/storage-shared'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('storage key utilities', () => {
  it('normalizes slashes, whitespace, and dot segments', () => {
    expect(normalizeStorageKey(' /foo//bar\\baz/ ')).toBe('foo/bar/baz')
    expect(normalizeStorageKey('../secret/./file.txt')).toBe('secret/file.txt')
    expect(normalizeStorageKey('   /./..   ')).toBe('')
  })

  it('decodes valid and invalid URI splat params', () => {
    expect(decodeStorageKeyParam(undefined)).toBe('')
    expect(decodeStorageKeyParam('uploads%2Fmy%20file.png')).toBe(
      'uploads/my file.png',
    )
    expect(decodeStorageKeyParam('%E0%A4%A/broken')).toBe('%E0%A4%A/broken')
  })

  it('encodes object paths and sanitizes filenames', () => {
    expect(encodeObjectPath('folder/my file(1).png')).toBe(
      'folder/my%20file(1).png',
    )
    expect(sanitizeFileName('path/to/hello world@2x!.png')).toBe(
      'hello_world_2x_.png',
    )
    expect(sanitizeFileName('')).toBe('file')
  })
})

describe('visibility and object key helpers', () => {
  it('resolves explicit and implicit visibility', () => {
    expect(resolveVisibility('private', 'uploads/a.png')).toBe('private')
    expect(resolveVisibility('public', 'private/a.png')).toBe('public')
    expect(resolveVisibility(undefined, 'private/a.png')).toBe('private')
    expect(resolveVisibility(undefined, 'private')).toBe('private')
    expect(resolveVisibility(undefined, 'uploads/a.png')).toBe('public')
  })

  it('builds object keys for custom keys and generated keys', () => {
    expect(
      buildObjectKey('photo.png', {
        customKey: 'docs/report.pdf',
        visibility: 'private',
      }),
    ).toBe('private/docs/report.pdf')

    expect(
      buildObjectKey('photo.png', {
        customKey: 'private/report.pdf',
        visibility: 'private',
      }),
    ).toBe('private/report.pdf')

    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(
      '00000000-0000-4000-8000-000000000001',
    )

    expect(
      buildObjectKey('my file.png', {
        prefix: 'avatars',
        visibility: 'private',
      }),
    ).toBe(
      'private/avatars/1700000000000-00000000-0000-4000-8000-000000000001-my_file.png',
    )

    expect(buildObjectKey('my file.png')).toBe(
      'uploads/1700000000000-00000000-0000-4000-8000-000000000001-my_file.png',
    )
  })

  it('detects private objects and builds access URLs', () => {
    expect(isPrivateObject('uploads/a.png')).toBe(false)
    expect(isPrivateObject('private/a.png')).toBe(true)
    expect(isPrivateObject('uploads/a.png', { visibility: 'private' })).toBe(
      true,
    )

    expect(
      buildObjectAccessUrl(
        'uploads/a b.png',
        'public',
        'https://cdn.example.com/',
      ),
    ).toBe('https://cdn.example.com/uploads/a%20b.png')
    expect(
      buildObjectAccessUrl(
        'private/a.png',
        'private',
        'https://cdn.example.com',
      ),
    ).toBe('/api/files/private/a.png')
  })
})

describe('buildStoredObjectHeaders', () => {
  it('sets content headers and optional download disposition', () => {
    const headers = buildStoredObjectHeaders(
      {
        key: 'uploads/hello world.txt',
        size: 128,
        etag: '"abc"',
        contentType: 'text/plain',
      },
      {
        requestUrl:
          'https://example.com/api/files/uploads/hello%20world.txt?download=1',
        cacheControl: 'public, max-age=60',
        cacheStatus: 'MISS',
      },
    )

    expect(headers.get('content-type')).toBe('text/plain')
    expect(headers.get('content-length')).toBe('128')
    expect(headers.get('etag')).toBe('"abc"')
    expect(headers.get('cache-control')).toBe('public, max-age=60')
    expect(headers.get('x-storage-cache')).toBe('MISS')
    expect(headers.get('content-disposition')).toBe(
      'attachment; filename="hello%20world.txt"',
    )
  })
})

describe('presigned URL signing and verification', () => {
  it('creates and verifies signed proxy URLs', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))

    const signedUrl = await createSignedProxyUrl({
      key: 'private/doc.pdf',
      operation: 'download',
      requestUrl: 'https://app.example.com/api/storage/presign',
      visibility: 'private',
      contentType: 'application/pdf',
      expiresInSeconds: 300,
      signingSecret: 'test-secret',
    })

    const parsed = new URL(signedUrl)
    expect(parsed.pathname).toBe('/api/storage/presigned/private/doc.pdf')

    const valid = await verifySignedProxyRequest({
      key: 'private/doc.pdf',
      operation: 'download',
      expires: parsed.searchParams.get('expires'),
      visibility: parsed.searchParams.get('visibility'),
      contentType: parsed.searchParams.get('contentType'),
      signature: parsed.searchParams.get('signature'),
      requestUrl: signedUrl,
      signingSecret: 'test-secret',
    })
    expect(valid).toEqual({ valid: true })

    const tampered = await verifySignedProxyRequest({
      key: 'private/other.pdf',
      operation: 'download',
      expires: parsed.searchParams.get('expires'),
      visibility: parsed.searchParams.get('visibility'),
      contentType: parsed.searchParams.get('contentType'),
      signature: parsed.searchParams.get('signature'),
      requestUrl: signedUrl,
      signingSecret: 'test-secret',
    })
    expect(tampered).toEqual({ valid: false, reason: 'Invalid signature' })

    vi.advanceTimersByTime(301 * 1000)
    const expired = await verifySignedProxyRequest({
      key: 'private/doc.pdf',
      operation: 'download',
      expires: parsed.searchParams.get('expires'),
      visibility: parsed.searchParams.get('visibility'),
      contentType: parsed.searchParams.get('contentType'),
      signature: parsed.searchParams.get('signature'),
      requestUrl: signedUrl,
      signingSecret: 'test-secret',
    })
    expect(expired).toEqual({ valid: false, reason: 'Presigned URL expired' })
  })

  it('rejects missing params and non-localhost calls without signing secret', async () => {
    await expect(
      verifySignedProxyRequest({
        key: '',
        operation: 'upload',
        expires: null,
        visibility: null,
        contentType: null,
        signature: null,
        requestUrl: 'https://app.example.com/api/storage/presigned/a',
      }),
    ).resolves.toEqual({ valid: false, reason: 'Missing presign parameters' })

    await expect(
      createSignedProxyUrl({
        key: 'uploads/a.txt',
        operation: 'upload',
        requestUrl: 'https://app.example.com/api/storage/presign',
        visibility: 'public',
        expiresInSeconds: 60,
      }),
    ).rejects.toThrow('Missing STORAGE_SIGNING_SECRET')
  })

  it('generates R2 S3 presigned URLs when credentials are provided', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'))

    const s3Url = await createR2S3PresignedUrl(
      {
        accountId: 'acc123',
        bucketName: 'my-bucket',
        accessKeyId: 'key123',
        secretAccessKey: 'secret123',
      },
      {
        key: 'uploads/hello world.txt',
        method: 'PUT',
        expiresInSeconds: 600,
      },
    )

    const parsed = new URL(s3Url)
    expect(parsed.origin).toBe('https://acc123.r2.cloudflarestorage.com')
    expect(parsed.pathname).toBe('/my-bucket/uploads/hello%20world.txt')
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256')
    expect(parsed.searchParams.get('X-Amz-Date')).toBe('20260101T120000Z')
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('600')
    expect(parsed.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/)

    const result = await generatePresignedUrl({
      key: 'uploads/hello.txt',
      operation: 'upload',
      requestUrl: 'https://app.example.com/api/storage/presign',
      publicBaseUrl: 'https://cdn.example.com',
      r2S3Config: {
        accountId: 'acc123',
        bucketName: 'my-bucket',
        accessKeyId: 'key123',
        secretAccessKey: 'secret123',
      },
    })

    expect(result.mode).toBe('r2-s3')
    expect(result.method).toBe('PUT')
    expect(result.accessUrl).toBe('https://cdn.example.com/uploads/hello.txt')
  })

  it('rejects invalid object keys in generatePresignedUrl', async () => {
    await expect(
      generatePresignedUrl({
        key: '../..',
        operation: 'upload',
        requestUrl: 'http://localhost:3000/api/storage/presign',
      }),
    ).rejects.toThrow('Invalid object key')
  })

  it('extracts managed storage keys only under the required prefix', () => {
    expect(
      extractManagedStorageKey(
        '/api/files/avatars/123-user%201.png',
        'avatars',
      ),
    ).toBe('avatars/123-user 1.png')
    expect(
      extractManagedStorageKey(
        'http://localhost:3000/api/files/avatars/123.png?v=1',
        'avatars',
        'https://cdn.example.com',
      ),
    ).toBe('avatars/123.png')
    expect(
      extractManagedStorageKey(
        'https://cdn.example.com/avatars/456.webp',
        'avatars',
        'https://cdn.example.com/',
      ),
    ).toBe('avatars/456.webp')
    expect(
      extractManagedStorageKey('/api/files/uploads/doc.pdf', 'avatars'),
    ).toBeNull()
    expect(
      extractManagedStorageKey(
        'https://external.example.com/avatars/ext.png',
        'avatars',
        'https://cdn.example.com',
      ),
    ).toBeNull()
  })
})
