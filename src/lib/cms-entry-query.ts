import { like, or } from 'drizzle-orm'

import * as schema from '#/db/schema'

export function buildCmsEntrySearchCondition(search: string | undefined) {
  const trimmed = search?.trim()
  if (!trimmed) {
    return undefined
  }
  const pattern = `%${trimmed}%`
  return or(
    like(schema.cmsEntry.title, pattern),
    like(schema.cmsEntry.slug, pattern),
    like(schema.cmsEntry.excerpt, pattern),
  )
}
