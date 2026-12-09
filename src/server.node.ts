import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import { wrapFetchWithSentry } from '@sentry/tanstackstart-react'

const fetch = createStartHandler(defaultStreamHandler)
const serverEntry = createServerEntry({ fetch })

export default wrapFetchWithSentry({
  fetch(request: Request) {
    return serverEntry.fetch(request)
  },
})
