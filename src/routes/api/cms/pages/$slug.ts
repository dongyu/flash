import { createFileRoute } from '@tanstack/react-router'

import { handlePublicPageBySlugApiRequest } from '#/lib/cms-public-api.server'

export const Route = createFileRoute('/api/cms/pages/$slug')({
  server: {
    handlers: {
      GET: ({ params }) => handlePublicPageBySlugApiRequest(params.slug),
    },
  },
})
