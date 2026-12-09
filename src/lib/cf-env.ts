import { AsyncLocalStorage } from 'node:async_hooks'
import { env as runtimeEnv } from 'cloudflare:workers'

interface WorkerContextStore {
  env: Cloudflare.Env
  ctx?: ExecutionContext
}

const workerEnvStorage = new AsyncLocalStorage<WorkerContextStore>()

export function runWithWorkerEnv<T>(
  env: Cloudflare.Env,
  fn: () => T,
  ctx?: ExecutionContext,
): T {
  return workerEnvStorage.run({ env, ctx }, fn)
}

export function getWorkerEnv(): Cloudflare.Env {
  return workerEnvStorage.getStore()?.env ?? runtimeEnv
}

export function getExecutionContext(): ExecutionContext | undefined {
  return workerEnvStorage.getStore()?.ctx
}
