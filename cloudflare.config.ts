import { config as loadDotenv } from 'dotenv'
import { bindings, defineConfig } from 'cf/config'

const LOCAL_D1_FALLBACK_ID = '00000000-0000-4000-8000-000000000001'

export default defineConfig(({ isPreview, mode }) => {
  loadDotenv({
    path: [
      ...(mode ? [`.env.${mode}.local`, `.env.${mode}`] : []),
      '.env.local',
      '.env',
    ],
    quiet: true,
  })

  const d1DatabaseId =
    process.env.CLOUDFLARE_D1_DATABASE_ID ||
    (mode === 'development' ? LOCAL_D1_FALLBACK_ID : undefined)

  return {
    worker: {
      name: 'flash',
      compatibilityDate: '2026-12-09',
      compatibilityFlags: ['nodejs_compat'],
      entrypoint: './src/server.ts',
      previewUrls: true,
      env: {
        DB: bindings.d1({
          name: process.env.CLOUDFLARE_D1_DATABASE_NAME || 'flash-db',
          ...(d1DatabaseId ? { id: d1DatabaseId } : {}),
        }),
        R2: bindings.r2({
          name: process.env.CLOUDFLARE_R2_BUCKET_NAME || 'flash-uploads',
        }),
        ...(process.env.R2_PUBLIC_URL
          ? {
              R2_PUBLIC_URL: bindings.text(process.env.R2_PUBLIC_URL),
            }
          : {}),
        ...(isPreview
          ? {
              SENTRY_ENVIRONMENT: bindings.text('preview'),
            }
          : {}),
      },
      observability: {
        enabled: true,
      },
    },
  }
})
