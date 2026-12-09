import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import * as Sentry from '@sentry/cloudflare'
import { runWithWorkerEnv } from '#/lib/cf-env'

type WorkerEnv = Cloudflare.Env & {
  SENTRY_DSN?: string
  SENTRY_TRACES_SAMPLE_RATE?: string
  SENTRY_RELEASE?: string
  CF_VERSION_METADATA?: {
    id: string
    tag?: string
  }
}

const fetch = createStartHandler(defaultStreamHandler)
const startEntry = createServerEntry({ fetch })

function parseSampleRate(raw: string | undefined): number | undefined {
  if (!raw) return undefined
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : undefined
}

const fallbackDsn = import.meta.env.VITE_SENTRY_DSN || undefined

const handler = {
  fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext) {
    return runWithWorkerEnv(env, () => startEntry.fetch(request), ctx)
  },
}

export default Sentry.withSentry<WorkerEnv>(
  (env) => ({
    dsn: env.SENTRY_DSN ?? fallbackDsn,
    environment:
      env.SENTRY_ENVIRONMENT ??
      (import.meta.env.PROD ? 'production' : 'development'),
    dataCollection: {
      userInfo: false,
      httpBodies: [],
    },
    tracesSampleRate: parseSampleRate(env.SENTRY_TRACES_SAMPLE_RATE) ?? 0.1,
    isStreamingResponse: (response) =>
      response.headers.get('content-type')?.startsWith('text/html')
        ? true
        : undefined,
  }),
  handler,
)
