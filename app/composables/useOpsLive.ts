import { liveResources, type LiveInvalidation } from '#shared/live-events'
import type { QueryFilters } from '@tanstack/vue-query'
import { affectsQuery } from '~/utils/live-queries'
import { subscribeToOpsLive } from '~/utils/ops-live-transport'
import type { OpsLiveEvent } from '~/utils/ops-live-source'

export function useOpsLive() {
  const client = useNuxtApp().$opsQueryClient
  const session = useOpsSession()
  const scope = computed(() => session.value?.session_id)
  let stop: (() => void) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: LiveInvalidation[] = []

  async function invalidate(filters: QueryFilters = {}) {
    // An initial GET in progress may have read the database before the notification.
    // TanStack reuses that request by default when the query has no cached data.
    await client.cancelQueries({
      fetchStatus: 'fetching',
      predicate: query => query.state.data === undefined && (filters.predicate?.(query) ?? true),
    })
    await client.invalidateQueries(filters)
  }

  function receive(event: OpsLiveEvent) {
    if (event.type === 'signout') {
      disconnect()
      client.clear()
      window.location.replace('/connexion')
      return
    }
    if (event.type === 'reset') {
      clearTimeout(timer)
      timer = undefined
      pending = []
      void invalidate()
      return
    }
    const change: LiveInvalidation = JSON.parse(event.data)
    if (!liveResources.includes(change.resource)) return
    pending.push(change)
    if (timer) return
    timer = setTimeout(() => {
      timer = undefined
      const batch = pending
      pending = []
      void invalidate({ predicate: query => batch.some(change => affectsQuery(query.queryKey, change)) })
    }, 50)
  }

  function disconnect() {
    stop?.()
    stop = undefined
    clearTimeout(timer)
    timer = undefined
    pending = []
  }

  function connect() {
    disconnect()
    if (scope.value !== undefined) stop = subscribeToOpsLive(scope.value || undefined, receive)
  }

  onMounted(() => {
    watch(scope, connect, { immediate: true })
    window.addEventListener('pagehide', disconnect)
    window.addEventListener('pageshow', reconnectAfterRestore)
  })
  function reconnectAfterRestore(event: PageTransitionEvent) {
    if (event.persisted) connect()
  }
  onScopeDispose(() => {
    disconnect()
    if (import.meta.client) {
      window.removeEventListener('pagehide', disconnect)
      window.removeEventListener('pageshow', reconnectAfterRestore)
    }
  })
}
