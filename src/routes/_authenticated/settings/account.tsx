import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_authenticated/settings/account')({
  staticData: {
    breadcrumb: [{ label: '设置' }, { label: '账户' }],
  },
  component: AccountSettingsPage,
})

function AccountSettingsPage() {
  const { user } = Route.useRouteContext()

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold">账户设置</h1>
      <p className="mt-2 text-muted-foreground">
        当前登录账户：{user.name}（{user.email}）
      </p>
    </div>
  )
}
