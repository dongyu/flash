import { createFileRoute, redirect, useRouteContext } from '@tanstack/react-router'

import { EntryEditor } from '#/components/cms/entry-editor'
import { listCategoriesFn, listTagsFn } from '#/lib/cms-taxonomy'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'
import type { PermissionSubject } from '#/lib/permissions'

export function ensureCmsWriteAccess(user: PermissionSubject) {
  if (!hasPermission(user, PERMISSIONS.CMS_WRITE)) {
    throw redirect({ to: '/', replace: true })
  }
}

export async function loadNewCmsEntryData() {
  const [categories, tags] = await Promise.all([
    listCategoriesFn(),
    listTagsFn(),
  ])
  return { categories, tags }
}

export const Route = createFileRoute('/_authenticated/cms/entries/new')({
  staticData: {
    breadcrumb: '新建内容',
  },
  beforeLoad: ({ context }) => {
    ensureCmsWriteAccess(context.user)
  },
  loader: () => loadNewCmsEntryData(),
  component: NewCmsEntryPage,
})

function NewCmsEntryPage() {
  const { user } = useRouteContext({ from: '/_authenticated' })
  const { categories, tags } = Route.useLoaderData()
  const canWrite = hasPermission(user, PERMISSIONS.CMS_WRITE)
  const canPublish = hasPermission(user, PERMISSIONS.CMS_PUBLISH)
  const canUploadMedia = hasPermission(user, PERMISSIONS.CMS_MEDIA)

  return (
    <EntryEditor
      mode="create"
      categories={categories}
      tags={tags}
      canWrite={canWrite}
      canPublish={canPublish}
      canUploadMedia={canUploadMedia}
    />
  )
}
