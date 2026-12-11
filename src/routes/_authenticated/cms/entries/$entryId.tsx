import { createFileRoute, useRouteContext } from '@tanstack/react-router'

import { EntryEditor } from '#/components/cms/entry-editor'
import { getCmsEntryFn } from '#/lib/cms-entry'
import { listCategoriesFn, listTagsFn } from '#/lib/cms-taxonomy'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'
import { ensureCmsReadAccess } from '#/routes/_authenticated/cms/entries/index'

export async function loadEditCmsEntryData(entryId: string) {
  const [entry, categories, tags] = await Promise.all([
    getCmsEntryFn({ data: { id: entryId } }),
    listCategoriesFn(),
    listTagsFn(),
  ])
  return { entry, categories, tags }
}

export const Route = createFileRoute('/_authenticated/cms/entries/$entryId')({
  staticData: {
    breadcrumb: '编辑内容',
  },
  beforeLoad: ({ context }) => {
    ensureCmsReadAccess(context.user)
  },
  loader: ({ params }) => loadEditCmsEntryData(params.entryId),
  component: EditCmsEntryPage,
})

function EditCmsEntryPage() {
  const { user } = useRouteContext({ from: '/_authenticated' })
  const { entry, categories, tags } = Route.useLoaderData()
  const canWrite = hasPermission(user, PERMISSIONS.CMS_WRITE)
  const canPublish = hasPermission(user, PERMISSIONS.CMS_PUBLISH)
  const canUploadMedia = hasPermission(user, PERMISSIONS.CMS_MEDIA)

  return (
    <EntryEditor
      mode="edit"
      entry={entry}
      categories={categories}
      tags={tags}
      canWrite={canWrite}
      canPublish={canPublish}
      canUploadMedia={canUploadMedia}
    />
  )
}
