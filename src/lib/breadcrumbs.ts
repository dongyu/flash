import type { LinkProps } from '@tanstack/react-router'

export interface BreadcrumbTrailItem {
  label: string
  to?: LinkProps['to']
}

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    breadcrumb?: string | BreadcrumbTrailItem | Array<BreadcrumbTrailItem>
  }
}

interface MatchWithBreadcrumb {
  staticData?: {
    breadcrumb?: string | BreadcrumbTrailItem | Array<BreadcrumbTrailItem>
  }
}

export function buildBreadcrumbTrail(
  matches: ReadonlyArray<MatchWithBreadcrumb>,
): Array<BreadcrumbTrailItem> {
  const trail: Array<BreadcrumbTrailItem> = []

  for (const match of matches) {
    const breadcrumb = match.staticData?.breadcrumb
    if (!breadcrumb) {
      continue
    }

    if (typeof breadcrumb === 'string') {
      trail.push({ label: breadcrumb })
    } else if (Array.isArray(breadcrumb)) {
      for (const item of breadcrumb) {
        trail.push(item)
      }
    } else {
      trail.push(breadcrumb)
    }
  }

  return trail
}
