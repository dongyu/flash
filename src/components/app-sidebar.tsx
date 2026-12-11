import type { ComponentProps } from 'react'
import { Link, useRouteContext } from '@tanstack/react-router'
import {
  BookOpen,
  FileText,
  ImageIcon,
  LayoutDashboard,
  Tags,
  Users,
  Zap,
} from 'lucide-react'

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
  const canReadCms = hasPermission(user, PERMISSIONS.CMS_READ)
  const canManageMedia = hasPermission(user, PERMISSIONS.CMS_MEDIA)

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

  const cmsNavItems: Array<NavMainItem> = [
    ...(canReadCms
      ? [
          {
            title: '内容管理',
            url: '/cms/entries' as const,
            icon: <FileText />,
          },
          {
            title: '分类与标签',
            url: '/cms/taxonomies' as const,
            icon: <Tags />,
          },
        ]
      : []),
    ...(canManageMedia
      ? [
          {
            title: '媒体库',
            url: '/cms/media' as const,
            icon: <ImageIcon />,
          },
        ]
      : []),
    ...(canReadCms
      ? [
          {
            title: '查看博客',
            url: '/posts' as const,
            icon: <BookOpen />,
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
        {cmsNavItems.length > 0 && (
          <NavMain label="CMS" items={cmsNavItems} />
        )}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
