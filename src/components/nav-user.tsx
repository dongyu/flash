import { useRef, useState } from 'react'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { BadgeCheckIcon, ChevronsUpDownIcon, LogOutIcon } from 'lucide-react'

import { Avatar, AvatarFallback, AvatarImage } from '#/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '#/components/ui/sidebar'
import { authClient } from '#/lib/auth-client'
import { getUserInitials } from '#/lib/user-validation'

export interface NavUserProps {
  user: {
    name: string
    email: string
    username?: string | null
    image?: string | null
  }
}

function UserBadge({ user }: NavUserProps) {
  const initials = getUserInitials(user.name, user.username)
  const avatarSrc = user.image ?? undefined

  return (
    <>
      <Avatar>
        <AvatarImage
          key={avatarSrc ?? 'no-avatar'}
          src={avatarSrc}
          alt={user.name}
        />
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{user.name}</span>
        <span className="truncate text-xs">{user.email}</span>
      </div>
    </>
  )
}

export function NavUser({ user }: NavUserProps) {
  const { isMobile, setOpenMobile } = useSidebar()
  const router = useRouter()
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const isSigningOutRef = useRef(false)

  async function handleSignOut() {
    if (isSigningOutRef.current) {
      return
    }

    isSigningOutRef.current = true
    setIsSigningOut(true)
    setSignOutError(null)

    try {
      const result = await authClient.signOut()
      if (result.error) {
        setSignOutError('退出登录失败，请稍后重试')
        return
      }

      setOpenMobile(false)
      await navigate({ to: '/login', replace: true })
      await router.invalidate()
    } catch {
      setSignOutError('退出登录失败，请稍后重试')
    } finally {
      isSigningOutRef.current = false
      setIsSigningOut(false)
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton size="lg" className="aria-expanded:bg-muted" />
            }
          >
            <UserBadge user={user} />
            <ChevronsUpDownIcon className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-fit"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <UserBadge user={user} />
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                render={
                  <Link
                    to="/settings/account"
                    onClick={() => setOpenMobile(false)}
                  />
                }
              >
                <BadgeCheckIcon />
                账户
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={isSigningOut}
              onClick={() => {
                void handleSignOut()
              }}
            >
              <LogOutIcon />
              退出登录
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
      {signOutError ? (
        <SidebarMenuItem>
          <p role="alert" className="px-2 py-1 text-xs text-destructive">
            {signOutError}
          </p>
        </SidebarMenuItem>
      ) : null}
    </SidebarMenu>
  )
}
