import { createFileRoute } from '@tanstack/react-router'

import { handlePublicPostBySlugApiRequest } from '#/lib/cms-public-api.server'

export const Route = createFileRoute('/api/cms/posts/$slug')({
  server: {
    handlers: {
      GET: ({ params }) => handlePublicPostBySlugApiRequest(params.slug),
    },
  },
})
