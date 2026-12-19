import { QueryClient, VueQueryPlugin, dehydrate, hydrate, type DehydratedState } from '@tanstack/vue-query'

export default defineNuxtPlugin(app => {
  const state = useState<DehydratedState | null>('ops-query-cache', () => null)
  const client: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: Infinity,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: false,
        retryOnMount: (): boolean => !app.isHydrating,
      },
      mutations: { retry: false },
    },
  })
  app.vueApp.use(VueQueryPlugin, { queryClient: client })
  if (import.meta.server) app.hook('app:rendered', () => {
    const snapshot = dehydrate(client, { shouldDehydrateQuery: query => query.state.status !== 'pending' })
    for (const query of snapshot.queries) {
      if (query.state.status !== 'error') continue
      // Preserve SSR errors such as a missing record without serializing the fetch request.
      const error = query.state.error as { statusCode?: number } | null
      const value = { name: 'RequestError', message: errorText(error), statusCode: error?.statusCode, data: { message: errorText(error) } }
      query.state.error = value
      query.state.fetchFailureReason = value
    }
    state.value = snapshot
  })
  if (import.meta.client && state.value) {
    hydrate(client, state.value)
    state.value = null
  }
  return { provide: { opsQueryClient: client } }
})
