export interface PublicEntryHeadData {
  entry: {
    title: string
    excerpt: string | null
    metaTitle: string | null
    metaDescription: string | null
  }
  isPreview: boolean
}

export function getPreviewStatusLabel(status: string): string {
  switch (status) {
    case 'draft':
      return '草稿'
    case 'archived':
      return '已归档'
    case 'published':
      return '定时发布（未到发布时间）'
    default:
      return status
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
  const title = entry.metaTitle || entry.title
  const description = entry.metaDescription || entry.excerpt || ''
  return {
    meta: [
      { title },
      ...(description ? [{ name: 'description', content: description }] : []),
      ...(loaderData.isPreview
        ? [{ name: 'robots', content: 'noindex, nofollow' }]
        : []),
    ],
  }
}
