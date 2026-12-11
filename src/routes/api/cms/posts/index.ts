import { createFileRoute } from '@tanstack/react-router'

import { handlePublicPostsApiRequest } from '#/lib/cms-public-api.server'

export const Route = createFileRoute('/api/cms/posts/')({
  server: {
    handlers: {
      GET: ({ request }) => handlePublicPostsApiRequest(request),
    },
  },
})
