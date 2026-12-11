import { createFileRoute } from '@tanstack/react-router'

import { handleUsersExportRequest } from '#/lib/user-export.server'

export const Route = createFileRoute('/api/users/export')({
  server: {
    handlers: {
      POST: ({ request }) => handleUsersExportRequest(request),
    },
  },
})
