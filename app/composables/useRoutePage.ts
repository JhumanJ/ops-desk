export function useRoutePage(pageKey: string, maxPage = 10_000, enabled = () => true) {
  const route = useRoute()
  const router = useRouter()
  return computed({
    get: () => {
      const raw = route.query[pageKey]
      const value = typeof raw === 'string' ? Number(raw) : 1
      return enabled() && Number.isInteger(value) && value >= 1 && value <= maxPage ? value : 1
    },
    set: (value: number) => {
      const current = router.currentRoute.value
      if (!enabled() || current.path !== route.path || value > maxPage) return
      void router.replace({ path: current.path, hash: current.hash,
        query: { ...current.query, [pageKey]: value > 1 ? value : undefined } })
    },
  })
}
