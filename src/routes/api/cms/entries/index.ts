import { createFileRoute } from '@tanstack/react-router'

import { handlePublicEntriesApiRequest } from '#/lib/cms-public-api.server'

export const Route = createFileRoute('/api/cms/entries/')({
  server: {
    handlers: {
      GET: ({ request }) => handlePublicEntriesApiRequest(request),
    },
  },
})
