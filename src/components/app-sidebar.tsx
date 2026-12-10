import type { ComponentProps } from 'react'
import { Link, useRouteContext } from '@tanstack/react-router'
import { LayoutDashboard, Users, Zap } from 'lucide-react'

import { NavMain } from '#/components/nav-main'
import type { NavMainItem } from '#/components/nav-main'
import { NavUser } from '#/components/nav-user'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '#/components/ui/sidebar'
import { PERMISSIONS, hasPermission } from '#/lib/permissions'

export function AppSidebar({ ...props }: ComponentProps<typeof Sidebar>) {
  const { user } = useRouteContext({ from: '/_authenticated' })
  const { setOpenMobile } = useSidebar()
  const canManageUsers = hasPermission(user, PERMISSIONS.USER_MANAGE)

  const navMainItems: Array<NavMainItem> = [
    {
      title: '概览',
      url: '/',
      icon: <LayoutDashboard />,
    },
    ...(canManageUsers
      ? [
          {
            title: '用户管理',
            url: '/users' as const,
            icon: <Users />,
          },
        ]
      : []),
  ]

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link to="/" onClick={() => setOpenMobile(false)} />}
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <Zap className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">Flash</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMainItems} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
