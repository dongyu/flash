// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  createPresignedUrl,
  deleteObject,
  getObject,
  getObjectMeta,
  getObjectUrl,
  uploadObject,
  verifyPresignedProxyRequest,
} from '#/lib/storage.node'

let tempUploadDir = ''
const originalUploadDir = process.env.UPLOAD_DIR
const originalSigningSecret = process.env.STORAGE_SIGNING_SECRET
const originalPublicUrl = process.env.R2_PUBLIC_URL

beforeEach(async () => {
  tempUploadDir = await mkdtemp(join(tmpdir(), 'flash-storage-test-'))
  process.env.UPLOAD_DIR = tempUploadDir
  process.env.STORAGE_SIGNING_SECRET = 'node-storage-secret'
  delete process.env.R2_PUBLIC_URL
})

afterEach(async () => {
  if (originalUploadDir === undefined) {
    delete process.env.UPLOAD_DIR
  } else {
    process.env.UPLOAD_DIR = originalUploadDir
  }

  if (originalSigningSecret === undefined) {
    delete process.env.STORAGE_SIGNING_SECRET
  } else {
    process.env.STORAGE_SIGNING_SECRET = originalSigningSecret
  }

  if (originalPublicUrl === undefined) {
    delete process.env.R2_PUBLIC_URL
  } else {
    process.env.R2_PUBLIC_URL = originalPublicUrl
  }

  if (tempUploadDir) {
    await rm(tempUploadDir, { recursive: true, force: true })
  }
})

describe('storage.node', () => {
  it('uploads, reads metadata, reads content, and deletes objects', async () => {
    const uploaded = await uploadObject('uploads/greeting.txt', 'hello flash', {
      contentType: 'text/plain',
      customMetadata: { visibility: 'public' },
    })

    expect(uploaded.key).toBe('uploads/greeting.txt')
    expect(uploaded.size).toBe(11)
    expect(uploaded.etag).toMatch(/^"[0-9a-f]{32}"$/)

    const meta = await getObjectMeta('uploads/greeting.txt')
    expect(meta).toMatchObject({
      key: 'uploads/greeting.txt',
      size: 11,
      contentType: 'text/plain',
      customMetadata: { visibility: 'public' },
    })

    const stored = await getObject('uploads/greeting.txt')
    expect(stored).not.toBeNull()
    const bodyText = await new Response(stored?.body).text()
    expect(bodyText).toBe('hello flash')

    await deleteObject('uploads/greeting.txt')
    expect(await getObjectMeta('uploads/greeting.txt')).toBeNull()
    expect(await getObject('uploads/greeting.txt')).toBeNull()
  })

  it('rejects empty normalized keys on upload and returns null on reads', async () => {
    await expect(uploadObject('../..', 'data')).rejects.toThrow(
      'Invalid object key',
    )
    expect(await getObjectMeta('../..')).toBeNull()
    expect(await getObject('../..')).toBeNull()
  })

  it('builds object URLs using R2_PUBLIC_URL when configured', () => {
    expect(getObjectUrl('uploads/a.png', 'public')).toBe(
      '/api/files/uploads/a.png',
    )

    process.env.R2_PUBLIC_URL = 'https://assets.example.com'
    expect(getObjectUrl('uploads/a.png', 'public')).toBe(
      'https://assets.example.com/uploads/a.png',
    )
    expect(getObjectUrl('private/a.png', 'private')).toBe(
      '/api/files/private/a.png',
    )
  })

  it('creates and verifies signed proxy URLs', async () => {
    const presigned = await createPresignedUrl({
      key: 'uploads/sample.json',
      operation: 'upload',
      requestUrl: 'https://example.com/api/storage/presign',
      contentType: 'application/json',
      expiresInSeconds: 120,
    })

    expect(presigned.mode).toBe('signed-proxy')
    expect(presigned.method).toBe('PUT')

    const parsed = new URL(presigned.url)
    const check = await verifyPresignedProxyRequest({
      key: 'uploads/sample.json',
      operation: 'upload',
      expires: parsed.searchParams.get('expires'),
      visibility: parsed.searchParams.get('visibility'),
      contentType: parsed.searchParams.get('contentType'),
      signature: parsed.searchParams.get('signature'),
      requestUrl: presigned.url,
    })

    expect(check).toEqual({ valid: true })
  })
})
