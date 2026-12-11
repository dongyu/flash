import { createFileRoute } from '@tanstack/react-router'

import { handlePublicTagsApiRequest } from '#/lib/cms-public-api.server'

export const Route = createFileRoute('/api/cms/tags')({
  server: {
    handlers: {
      GET: () => handlePublicTagsApiRequest(),
    },
  },
})
