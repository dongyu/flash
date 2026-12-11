import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRightIcon, BookOpenIcon, ZapIcon } from 'lucide-react'

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              to="/posts"
              className="flex items-center gap-2 font-semibold tracking-tight text-foreground transition-opacity hover:opacity-80"
            >
              <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <ZapIcon className="size-4" />
              </span>
              <span>Flash</span>
            </Link>
            <nav aria-label="公开导航" className="flex items-center gap-4 text-sm">
              <Link
                to="/posts"
                className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground [&.active]:font-medium [&.active]:text-foreground"
              >
                <BookOpenIcon className="size-4" />
                <span>文章</span>
              </Link>
            </nav>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>管理后台</span>
            <ArrowUpRightIcon className="size-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>

      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <p>Flash CMS · 公开内容站点</p>
          <div className="flex items-center gap-4">
            <Link to="/posts" className="hover:text-foreground">
              全部文章
            </Link>
            <Link to="/" className="hover:text-foreground">
              管理后台
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
