import { createFileRoute } from '@tanstack/react-router'

import { handlePublicCategoriesApiRequest } from '#/lib/cms-public-api.server'

export const Route = createFileRoute('/api/cms/categories')({
  server: {
    handlers: {
      GET: () => handlePublicCategoriesApiRequest(),
    },
  },
})
