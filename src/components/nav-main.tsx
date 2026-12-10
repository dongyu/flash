import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#/components/ui/collapsible'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '#/components/ui/sidebar'

export interface NavMainSubItem {
  title: string
  url: NonNullable<LinkProps['to']>
}

export interface NavMainItem {
  title: string
  url?: NonNullable<LinkProps['to']>
  activePrefix?: string
  icon?: ReactNode
  isActive?: boolean
  items?: Array<NavMainSubItem>
}

function isRouteActive(pathname: string, url: string): boolean {
  if (url === '/') {
    return pathname === '/'
  }
  return pathname === url || pathname.startsWith(`${url}/`)
}

function isGroupActive(pathname: string, item: NavMainItem): boolean {
  if (item.isActive !== undefined) {
    return item.isActive
  }
  if (
    item.activePrefix &&
    (pathname === item.activePrefix ||
      pathname.startsWith(`${item.activePrefix}/`))
  ) {
    return true
  }
  if (item.items?.some((subItem) => isRouteActive(pathname, subItem.url))) {
    return true
  }
  return item.url ? isRouteActive(pathname, item.url) : false
}

function CollapsibleNavItem({
  item,
  pathname,
}: {
  item: NavMainItem & { items: Array<NavMainSubItem> }
  pathname: string
}) {
  const active = isGroupActive(pathname, item)
  const [open, setOpen] = useState(active)

  useEffect(() => {
    if (active) {
      setOpen(true)
    }
  }, [active, pathname])

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="group/collapsible"
      render={<SidebarMenuItem />}
    >
      <CollapsibleTrigger
        render={<SidebarMenuButton tooltip={item.title} isActive={active} />}
      >
        {item.icon}
        <span>{item.title}</span>
        <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-open/collapsible:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub>
          {item.items.map((subItem) => (
            <SidebarMenuSubItem key={subItem.title}>
              <SidebarMenuSubButton
                isActive={isRouteActive(pathname, subItem.url)}
                render={<Link to={subItem.url} />}
              >
                <span>{subItem.title}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function NavMain({ items }: { items: Array<NavMainItem> }) {
  const pathname = useLocation({ select: (location) => location.pathname })

  return (
    <SidebarGroup>
      <SidebarGroupLabel>导航</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          if (item.items && item.items.length > 0) {
            return (
              <CollapsibleNavItem
                key={item.title}
                item={{ ...item, items: item.items }}
                pathname={pathname}
              />
            )
          }

          if (!item.url) {
            return null
          }

          return (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                tooltip={item.title}
                isActive={isRouteActive(pathname, item.url)}
                render={<Link to={item.url} />}
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
