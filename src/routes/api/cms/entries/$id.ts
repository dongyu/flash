import { createFileRoute } from '@tanstack/react-router'

import { handlePublicEntryByIdApiRequest } from '#/lib/cms-public-api.server'

export const Route = createFileRoute('/api/cms/entries/$id')({
  server: {
    handlers: {
      GET: ({ params }) => handlePublicEntryByIdApiRequest(params.id),
    },
  },
})
