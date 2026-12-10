import { useCallback, useMemo, useState } from 'react'

export function parsePositivePage(value: unknown, defaultPage = 1): number {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 ? value : defaultPage
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value)
    return Number.isInteger(parsed) && parsed >= 1 ? parsed : defaultPage
  }
  return defaultPage
}

export function isSameDataTableSearch<TSearch extends Record<string, unknown>>(
  current: TSearch,
  next: TSearch,
): boolean {
  const keys = new Set([...Object.keys(current), ...Object.keys(next)])
  for (const key of keys) {
    if (current[key] !== next[key]) {
      return false
    }
  }
  return true
}

export interface CreateDataTableSearchHelperOptions<
  TSearch extends Record<string, unknown>,
> {
  parse: (raw: Record<string, unknown>) => TSearch
  pageKey?: string
  defaultPage?: number
}

export interface DataTableSearchHelper<
  TSearch extends Record<string, unknown>,
> {
  parse: (raw: Record<string, unknown>) => TSearch
  isSameSearch: (current: TSearch, next: TSearch) => boolean
  withFilterChange: (current: TSearch, updates: Partial<TSearch>) => TSearch
  withPageChange: (current: TSearch, page: number) => TSearch
}

export function createDataTableSearchHelper<
  TSearch extends Record<string, unknown>,
>({
  parse,
  pageKey = 'page',
  defaultPage = 1,
}: CreateDataTableSearchHelperOptions<TSearch>): DataTableSearchHelper<TSearch> {
  return {
    parse,
    isSameSearch: (current, next) =>
      isSameDataTableSearch(parse(current), parse(next)),
    withFilterChange: (current, updates) =>
      parse({
        ...current,
        ...updates,
        [pageKey]: defaultPage,
      }),
    withPageChange: (current, page) =>
      parse({
        ...current,
        [pageKey]: page,
      }),
  }
}

export interface UseDataTableRouterSearchOptions<
  TSearch extends Record<string, unknown>,
> {
  search: TSearch
  navigate: (options: { search: TSearch }) => Promise<unknown> | unknown
  router: { invalidate: () => Promise<unknown> | unknown }
  parse: (raw: Record<string, unknown>) => TSearch
  pageKey?: string
  defaultPage?: number
}

export interface UseDataTableRouterSearchResult<
  TSearch extends Record<string, unknown>,
> {
  isRefreshing: boolean
  navigateOrRefresh: (next: Partial<TSearch>) => Promise<void>
  applyFilters: (updates: Partial<TSearch>) => Promise<void>
  setPage: (page: number) => Promise<void>
  resetFilters: (defaults?: Partial<TSearch>) => Promise<void>
}

export function useDataTableRouterSearch<
  TSearch extends Record<string, unknown>,
>({
  search,
  navigate,
  router,
  parse,
  pageKey = 'page',
  defaultPage = 1,
}: UseDataTableRouterSearchOptions<TSearch>): UseDataTableRouterSearchResult<TSearch> {
  const [isRefreshing, setIsRefreshing] = useState(false)

  const searchHelper = useMemo(
    () =>
      createDataTableSearchHelper({
        parse,
        pageKey,
        defaultPage,
      }),
    [parse, pageKey, defaultPage],
  )

  const navigateOrRefresh = useCallback(
    async (next: Partial<TSearch>) => {
      const nextQuery = searchHelper.parse(next)

      if (searchHelper.isSameSearch(search, nextQuery)) {
        setIsRefreshing(true)
        try {
          await router.invalidate()
        } finally {
          setIsRefreshing(false)
        }
        return
      }

      await navigate({ search: nextQuery })
    },
    [search, searchHelper, router, navigate],
  )

  const applyFilters = useCallback(
    async (updates: Partial<TSearch>) => {
      await navigateOrRefresh(searchHelper.withFilterChange(search, updates))
    },
    [navigateOrRefresh, searchHelper, search],
  )

  const setPage = useCallback(
    async (page: number) => {
      await navigateOrRefresh(searchHelper.withPageChange(search, page))
    },
    [navigateOrRefresh, searchHelper, search],
  )

  const resetFilters = useCallback(
    async (defaults: Partial<TSearch> = {}) => {
      await navigateOrRefresh({
        ...defaults,
        [pageKey]: defaultPage,
      })
    },
    [navigateOrRefresh, pageKey, defaultPage],
  )

  return {
    isRefreshing,
    navigateOrRefresh,
    applyFilters,
    setPage,
    resetFilters,
  }
}
