import { useQuery, type QueryKey } from '@tanstack/vue-query'

interface OpsQueryOptions {
  enabled?: MaybeRefOrGetter<boolean>
  server?: boolean
}

export function useOpsQuery<T>(
  key: MaybeRefOrGetter<QueryKey>,
  fetcher: (signal: AbortSignal) => Promise<T>,
  options: OpsQueryOptions = {},
) {
  const ready = ref(options.server !== false)
  if (!ready.value) onMounted(() => { ready.value = true })
  const enabled = computed(() => ready.value && toValue(options.enabled) !== false)
  const query = useQuery<T, Error>({
    queryKey: computed(() => toValue(key)),
    queryFn: ({ signal }) => fetcher(signal),
    enabled,
  })
  async function suspense() {
    if (enabled.value) await query.suspense().catch(() => undefined)
  }
  // Register on both sides so Vue assigns the same hydration IDs to descendants.
  onServerPrefetch(suspense)
  const status = computed(() => query.isPending.value && !query.isFetching.value ? 'idle' : query.status.value)
  const data = computed(() => {
    const code = (query.error.value as { statusCode?: number } | null)?.statusCode
    if (code === 401 || code === 403 || code === 404 || code === 410) return undefined
    return query.data.value
  })
  return { data, status, error: query.error, isFetching: query.isFetching, refresh: () => query.refetch(), suspense }
}
