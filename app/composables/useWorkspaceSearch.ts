import type { SearchHit } from '#shared/meetings'

export const hitLabels = {
  contacts: 'Personne', organizations: 'Organisation', clients: 'Client',
  meetings: 'Meeting', tasks: 'Tâche', members: 'Équipe',
}
export function hitPath(hit: SearchHit) {
  return '/' + hit.kind + '/' + hit.id
}
export function useWorkspaceSearch(term: () => string | undefined) {
  const request = useRequestFetch()
  const q = ref<string>()
  watch(term,(value,_,cleanup) => {
    q.value = undefined
    if (value === undefined) return
    const timer = setTimeout(() => { q.value = value.trim().slice(0,200) },150)
    cleanup(() => clearTimeout(timer))
  }, { immediate: true })
  return useOpsQuery(() => ['search',q.value],signal =>
    request<SearchHit[]>('/api/v1/search',{ signal,query: { q: q.value } }),{ enabled: () => q.value !== undefined })
}
