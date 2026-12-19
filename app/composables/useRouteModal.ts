import type { LocationQueryRaw, RouteLocationRaw } from 'vue-router'

export function useRouteModal<const Mode extends string>(modes: readonly Mode[], key = 'modal', maxPage = 10_000) {
  const route = useRoute()
  const router = useRouter()
  const targetKey = `${key}_id`
  const pageKey = `${key}_page`
  const mode = computed(() => modes.find(value => value === route.query[key]))
  const target = computed(() => {
    const value = route.query[targetKey]
    return mode.value && typeof value === 'string' ? value : undefined
  })

  const page = useRoutePage(pageKey, maxPage, () => !!mode.value && router.currentRoute.value.query[key] === mode.value)

  function matchesPrevious(to: RouteLocationRaw) {
    const back = router.options.history.state.back
    if (typeof back !== 'string' || !back) return false
    // Resolve both queries as objects so equivalent encodings (e.g. %20 and +) match.
    const { path, query, hash } = router.resolve(back)
    return router.resolve({ path, query, hash }).fullPath === router.resolve(to).fullPath
  }

  function show(value: Mode, id?: string, options?: { replace?: boolean, query?: LocationQueryRaw }) {
    const current = router.currentRoute.value
    const sameTarget = id && current.query[targetKey] === id
    const to = { path: current.path, hash: current.hash,
      query: { ...current.query, [pageKey]: sameTarget ? current.query[pageKey] : undefined,
        ...options?.query, [key]: value, [targetKey]: id } }
    if (options?.replace) {
      if (matchesPrevious(to)) return router.back()
      return router.replace(to)
    }
    // An opening may pin a relative filter (e.g. last week) in the shared URL.
    if (options?.query || sameTarget) return router.push({ ...to, state: { [key + 'Parent']: current.fullPath } })
    return router.push(to)
  }

  function close(query?: LocationQueryRaw) {
    const current = router.currentRoute.value
    if (!modes.some(value => value === current.query[key])) return
    const to = { path: current.path, hash: current.hash,
      query: { ...current.query, ...query, [key]: undefined, [targetKey]: undefined, [pageKey]: undefined } }
    // When opened here, restore the previous entry so Forward reopens the dialog.
    // A direct link may have no matching entry in this tab.
    const { state } = router.options.history
    if (matchesPrevious(to) || (!query && state.back && state.back === state[key + 'Parent'])) {
      router.back()
      return
    }
    return router.replace(to)
  }

  const open = computed({
    get: () => mode.value !== undefined,
    set: (value: boolean) => {
      if (!value && mode.value) void close()
      if (value && !mode.value && modes.length === 1 && modes[0]) void show(modes[0])
    },
  })
  return { mode, target, page, open, show, close }
}
