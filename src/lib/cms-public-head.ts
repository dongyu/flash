export interface PublicEntryHeadData {
  entry: {
    title: string
  }
}

export function buildPublicEntryHead(
  loaderData: PublicEntryHeadData | undefined,
  notFoundTitle: string,
) {
  const entry = loaderData?.entry
  if (!entry) {
    return {
      meta: [{ title: notFoundTitle }],
    }
  }
  return {
    meta: [{ title: entry.title }],
  }
}
