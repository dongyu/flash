import { useState } from 'react'
import {
  createFileRoute,
  redirect,
  useRouteContext,
  useRouter,
} from '@tanstack/react-router'
import { PencilIcon, PlusIcon, TagsIcon, Trash2Icon } from 'lucide-react'

import {
  CategoryFormDialog,
  DeleteTaxonomyDialog,
  TagFormDialog,
} from '#/components/cms-taxonomy-dialogs'
import type { DeleteTaxonomyDialogProps } from '#/components/cms-taxonomy-dialogs'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { listCategoriesFn, listTagsFn } from '#/lib/cms-taxonomy'
import type { CmsCategoryRecord, CmsTagRecord } from '#/lib/cms-taxonomy'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'
import type { PermissionSubject } from '#/lib/permissions'

export function ensureCmsReadAccess(user: PermissionSubject) {
  if (!hasPermission(user, PERMISSIONS.CMS_READ)) {
    throw redirect({ to: '/', replace: true })
  }
}

export async function loadCmsTaxonomiesData() {
  const [categories, tags] = await Promise.all([
    listCategoriesFn(),
    listTagsFn(),
  ])
  return {
    categories,
    tags,
  }
}

export const Route = createFileRoute('/_authenticated/cms/taxonomies')({
  staticData: {
    breadcrumb: '分类与标签',
  },
  beforeLoad: ({ context }) => {
    ensureCmsReadAccess(context.user)
  },
  loader: () => loadCmsTaxonomiesData(),
  component: CmsTaxonomiesPage,
})

const updatedAtFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function formatDate(value: string) {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? '-' : updatedAtFormatter.format(parsed)
}

function CmsTaxonomiesPage() {
  const router = useRouter()
  const { user } = useRouteContext({ from: '/_authenticated' })
  const { categories, tags } = Route.useLoaderData()
  const canWriteCms = hasPermission(user, PERMISSIONS.CMS_WRITE)

  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false)
  const [editingCategory, setEditingCategory] =
    useState<CmsCategoryRecord | null>(null)

  const [tagDialogOpen, setTagDialogOpen] = useState(false)
  const [editingTag, setEditingTag] = useState<CmsTagRecord | null>(null)

  const [deleteTarget, setDeleteTarget] =
    useState<DeleteTaxonomyDialogProps['target']>(null)

  async function refreshTaxonomies() {
    await router.invalidate()
  }

  function openCreateCategory() {
    setEditingCategory(null)
    setCategoryDialogOpen(true)
  }

  function openEditCategory(category: CmsCategoryRecord) {
    setEditingCategory(category)
    setCategoryDialogOpen(true)
  }

  function openCreateTag() {
    setEditingTag(null)
    setTagDialogOpen(true)
  }

  function openEditTag(tag: CmsTagRecord) {
    setEditingTag(tag)
    setTagDialogOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TagsIcon className="size-5 text-muted-foreground" />
            <h1 className="text-2xl font-semibold tracking-tight">
              分类与标签
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            管理 CMS 内容的扁平分类与标签，支持自定义或自动生成 Slug。
          </p>
        </div>
      </div>

      <Tabs defaultValue="categories" className="space-y-4">
        <TabsList>
          <TabsTrigger value="categories">
            分类
            <Badge variant="secondary" className="ml-1.5">
              {categories.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="tags">
            标签
            <Badge variant="secondary" className="ml-1.5">
              {tags.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="categories" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              每篇文章可归属一个分类，删除分类后关联文章会自动变为未分类。
            </p>
            {canWriteCms ? (
              <Button type="button" onClick={openCreateCategory}>
                <PlusIcon />
                新建分类
              </Button>
            ) : null}
          </div>

          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>描述</TableHead>
                  <TableHead>更新时间</TableHead>
                  {canWriteCms ? (
                    <TableHead className="w-[140px] text-right">操作</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canWriteCms ? 5 : 4}
                      className="h-24 text-center text-muted-foreground"
                    >
                      暂无分类
                    </TableCell>
                  </TableRow>
                ) : (
                  categories.map((category) => (
                    <TableRow key={category.id}>
                      <TableCell className="font-medium">
                        {category.name}
                      </TableCell>
                      <TableCell>
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                          {category.slug}
                        </code>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground">
                        {category.description ?? '-'}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(category.updatedAt)}
                      </TableCell>
                      {canWriteCms ? (
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`编辑分类 ${category.name}`}
                              onClick={() => openEditCategory(category)}
                            >
                              <PencilIcon className="size-4" />
                              编辑
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`删除分类 ${category.name}`}
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'category',
                                  item: category,
                                })
                              }
                            >
                              <Trash2Icon className="size-4" />
                              删除
                            </Button>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="tags" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              文章可关联多个标签，删除标签会同步移除文章与标签的关联。
            </p>
            {canWriteCms ? (
              <Button type="button" onClick={openCreateTag}>
                <PlusIcon />
                新建标签
              </Button>
            ) : null}
          </div>

          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>更新时间</TableHead>
                  {canWriteCms ? (
                    <TableHead className="w-[140px] text-right">操作</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {tags.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canWriteCms ? 4 : 3}
                      className="h-24 text-center text-muted-foreground"
                    >
                      暂无标签
                    </TableCell>
                  </TableRow>
                ) : (
                  tags.map((tag) => (
                    <TableRow key={tag.id}>
                      <TableCell className="font-medium">{tag.name}</TableCell>
                      <TableCell>
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                          {tag.slug}
                        </code>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(tag.updatedAt)}
                      </TableCell>
                      {canWriteCms ? (
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`编辑标签 ${tag.name}`}
                              onClick={() => openEditTag(tag)}
                            >
                              <PencilIcon className="size-4" />
                              编辑
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`删除标签 ${tag.name}`}
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'tag',
                                  item: tag,
                                })
                              }
                            >
                              <Trash2Icon className="size-4" />
                              删除
                            </Button>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      <CategoryFormDialog
        category={editingCategory}
        open={categoryDialogOpen}
        onOpenChange={setCategoryDialogOpen}
        onSuccess={refreshTaxonomies}
      />

      <TagFormDialog
        tag={editingTag}
        open={tagDialogOpen}
        onOpenChange={setTagDialogOpen}
        onSuccess={refreshTaxonomies}
      />

      <DeleteTaxonomyDialog
        target={deleteTarget}
        open={deleteTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeleteTarget(null)
          }
        }}
        onSuccess={refreshTaxonomies}
      />
    </div>
  )
}
