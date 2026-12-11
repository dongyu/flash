import { like } from 'drizzle-orm'

import * as schema from '#/db/schema'

export function buildCmsEntrySearchCondition(search: string | undefined) {
  const trimmed = search?.trim()
  if (!trimmed) {
    return undefined
  }
  return like(schema.cmsEntry.title, `%${trimmed}%`)
}
