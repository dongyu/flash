// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  getExecutionContext,
  getWorkerEnv,
  runWithWorkerEnv,
} from '#/lib/cf-env'

describe('cf-env', () => {
  it('returns fallback env and undefined execution context outside runWithWorkerEnv', () => {
    expect(getWorkerEnv()).toEqual({})
    expect(getExecutionContext()).toBeUndefined()
  })

  it('provides isolated worker env and execution context inside async scopes', async () => {
    const outerEnv = { NAME: 'outer' } as unknown as Cloudflare.Env
    const innerEnv = { NAME: 'inner' } as unknown as Cloudflare.Env
    const outerCtx = { waitUntil: () => {} } as unknown as ExecutionContext
    const innerCtx = { waitUntil: () => {} } as unknown as ExecutionContext

    const result = await runWithWorkerEnv(
      outerEnv,
      async () => {
        expect(getWorkerEnv()).toBe(outerEnv)
        expect(getExecutionContext()).toBe(outerCtx)

        const nested = await runWithWorkerEnv(
          innerEnv,
          async () => {
            await Promise.resolve()
            expect(getWorkerEnv()).toBe(innerEnv)
            expect(getExecutionContext()).toBe(innerCtx)
            return 'ok'
          },
          innerCtx,
        )

        expect(getWorkerEnv()).toBe(outerEnv)
        expect(getExecutionContext()).toBe(outerCtx)
        return nested
      },
      outerCtx,
    )

    expect(result).toBe('ok')
    expect(getExecutionContext()).toBeUndefined()
  })
})
