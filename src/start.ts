import { createMiddleware, createStart } from '@tanstack/react-start'

const sentryRequestMiddleware = createMiddleware().server(async ({ next }) => {
  const { captureException } = await import('@sentry/cloudflare')
  try {
    return await next()
  } catch (error) {
    captureException(error, {
      mechanism: {
        type: 'auto.middleware.tanstackstart.request',
        handled: false,
      },
    })
    throw error
  }
})

const sentryFunctionMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next, serverFnMeta }) => {
    const {
      SEMANTIC_ATTRIBUTE_SENTRY_OP,
      SEMANTIC_ATTRIBUTE_SENTRY_ORIGIN,
      captureException,
      startSpan,
    } = await import('@sentry/cloudflare')

    const fnName = serverFnMeta.name || serverFnMeta.id || 'serverFn'
    return startSpan(
      {
        op: 'function.tanstackstart',
        name: `serverFn ${fnName}`,
        attributes: {
          [SEMANTIC_ATTRIBUTE_SENTRY_OP]: 'function.tanstackstart',
          [SEMANTIC_ATTRIBUTE_SENTRY_ORIGIN]:
            'auto.function.tanstackstart.server',
          ...(serverFnMeta.id
            ? { 'tanstackstart.function.id': serverFnMeta.id }
            : {}),
          ...(serverFnMeta.filename
            ? { 'tanstackstart.function.filename': serverFnMeta.filename }
            : {}),
        },
      },
      async () => {
        try {
          return await next()
        } catch (error) {
          captureException(error, {
            mechanism: {
              type: 'auto.middleware.tanstackstart.server_function',
              handled: false,
            },
          })
          throw error
        }
      },
    )
  },
)

export const startInstance = createStart(() => ({
  requestMiddleware: [sentryRequestMiddleware],
  functionMiddleware: [sentryFunctionMiddleware],
}))
