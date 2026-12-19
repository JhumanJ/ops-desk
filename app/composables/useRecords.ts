import type { Entry, Resource, ResultPage } from '#shared/records'

export function useRecords(kind: Resource, params: () => Record<string, string | number | undefined>) {
  const request = useRequestFetch()
  return useOpsQuery<ResultPage>(() => [kind, params()], signal =>
    request<ResultPage>('/api/v1/' + kind, { signal, query: params() }))
}

export function useRecord(kind: Resource, id: MaybeRefOrGetter<string | undefined>) {
  const request = useRequestFetch()
  return useOpsQuery<Entry>(() => [kind, toValue(id)], signal =>
    request<Entry>('/api/v1/' + kind + '/' + toValue(id), { signal }),
  { enabled: () => Boolean(toValue(id)) })
}

export function useFilterText() {
  const search = ref('')
  const query = ref('')
  watch(search, (text, _, onCleanup) => {
    const timer = setTimeout(() => { query.value = text.trim() }, 180)
    onCleanup(() => clearTimeout(timer))
  })
  return { search, query }
}
