import { resolve } from 'node:path'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [viteReact()],
  resolve: {
    tsconfigPaths: true,
    alias: [
      {
        find: /^@\//,
        replacement: `${resolve(import.meta.dirname, 'src')}/`,
      },
      {
        find: 'cloudflare:workers',
        replacement: resolve(
          import.meta.dirname,
          'src/test/cloudflare-workers.ts',
        ),
      },
    ],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'src/test/**',
        'src/components/ui/**',
        'src/routeTree.gen.ts',
        'src/**/*.d.ts',
      ],
    },
  },
})
