export interface BreadcrumbTrailItem {
  label: string
  to?: string
}

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    breadcrumb?: string | Array<BreadcrumbTrailItem>
  }
}

interface MatchWithBreadcrumb {
  pathname: string
  staticData?: {
    breadcrumb?: string | Array<BreadcrumbTrailItem>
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
      trail.push({ label: breadcrumb, to: match.pathname })
    } else {
      for (const item of breadcrumb) {
        trail.push(item)
      }
    }
  }

  return trail
}
