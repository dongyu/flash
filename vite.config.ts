import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { sentryCloudflareVitePlugin } from '@sentry/cloudflare/vite'
import { sentryTanstackStart } from '@sentry/tanstackstart-react/vite'

const isNitro = Boolean(process.env.NITRO_PRESET)

function nodeRuntimeAliasPlugin(): Plugin {
  const aliases = new Map<string, string>([
    [
      resolve(import.meta.dirname, 'src/db/index.ts'),
      resolve(import.meta.dirname, 'src/db/index.node.ts'),
    ],
    [
      resolve(import.meta.dirname, 'src/lib/auth.ts'),
      resolve(import.meta.dirname, 'src/lib/auth.node.ts'),
    ],
    [
      resolve(import.meta.dirname, 'src/lib/storage.ts'),
      resolve(import.meta.dirname, 'src/lib/storage.node.ts'),
    ],
  ])

  const specifierAliases = new Map<string, string>([
    ['#/db', resolve(import.meta.dirname, 'src/db/index.node.ts')],
    ['#/db/index', resolve(import.meta.dirname, 'src/db/index.node.ts')],
    ['#/db/index.ts', resolve(import.meta.dirname, 'src/db/index.node.ts')],
    ['#/lib/auth', resolve(import.meta.dirname, 'src/lib/auth.node.ts')],
    ['#/lib/auth.ts', resolve(import.meta.dirname, 'src/lib/auth.node.ts')],
    ['#/lib/storage', resolve(import.meta.dirname, 'src/lib/storage.node.ts')],
    [
      '#/lib/storage.ts',
      resolve(import.meta.dirname, 'src/lib/storage.node.ts'),
    ],
  ])

  return {
    name: 'node-runtime-alias',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      const direct = specifierAliases.get(source)
      if (direct) return direct

      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      })
      if (resolved?.id) {
        const mapped = aliases.get(resolved.id)
        if (mapped) return mapped
      }
      return null
    },
  }
}

const config = defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: [
      {
        find: /^@\//,
        replacement: `${resolve(import.meta.dirname, 'src')}/`,
      },
    ],
  },
  plugins: [
    devtools(),
    ...(isNitro
      ? [
          nodeRuntimeAliasPlugin(),
          nitro({ rollupConfig: { external: [/^@sentry\//] } }),
        ]
      : [
          cloudflare({ viteEnvironment: { name: 'ssr' } }),
          sentryCloudflareVitePlugin({ autoInstrumentation: false }),
        ]),
    tailwindcss(),
    tanstackStart(
      isNitro
        ? {
            start: { entry: 'start.node.ts' },
            server: { entry: 'server.node.ts' },
          }
        : undefined,
    ),
    viteReact(),
    sentryTanstackStart({
      org: process.env.SENTRY_ORG ?? process.env.VITE_SENTRY_ORG,
      project: process.env.SENTRY_PROJECT ?? process.env.VITE_SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      autoInstrumentMiddleware: isNitro,
    }),
  ],
})

export default config
