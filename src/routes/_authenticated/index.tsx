import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_authenticated/')({
  staticData: {
    breadcrumb: '概览',
  },
  component: HomeOverviewPage,
})

function HomeOverviewPage() {
  const { user } = Route.useRouteContext()

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold">概览</h1>
      <p className="mt-2 text-muted-foreground">
        欢迎回来，{user.name}（{user.email}）
      </p>
    </div>
  )
}
