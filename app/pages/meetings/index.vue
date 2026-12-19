<script setup lang="ts">
import { meetingKinds, type MeetingDetail, type MeetingInput, type MeetingQuery, type MeetingSummary } from '#shared/meetings'
import { meetingMonthRange, meetingRelations, shiftMeetingMonth } from '~/utils/meeting-display'

useHead({ title: 'Meetings' })
const route = useRoute()
const router = useRouter()
const request = useRequestFetch()
const { $opsQueryClient } = useNuxtApp()
const { open, show, close } = useRouteModal(['nouveau-meeting'])
const busy = ref(false)
const query = (key: string) => typeof route.query[key] === 'string' ? route.query[key] : undefined
const page = useRoutePage('page', Math.floor(100_000 / 30) + 1)
const calendar = computed(() => route.query.vue === 'calendrier')
const month = computed(() => {
  const value = query('mois')
  return value && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : today().slice(0, 7)
})
const views = [
  { label: 'Liste', icon: 'i-lucide-list', value: 'liste' },
  { label: 'Calendrier', icon: 'i-lucide-calendar-days', value: 'calendrier' },
]
const view = computed({
  get: () => calendar.value ? 'calendrier' : 'liste',
  set: (value: string) => {
    void navigateTo({ query: {
      ...route.query, vue: value === 'calendrier' ? value : undefined,
      mois: value === 'calendrier' ? query('from')?.slice(0, 7) : undefined, page: undefined, from: undefined, to: undefined,
    } })
  },
})
function changeMonth(value?: string) {
  void navigateTo({ query: { ...route.query, mois: value, page: undefined } })
}

const criteria = computed(() => {
  const selected: Partial<MeetingQuery> = { kind: meetingKinds.find(kind => kind === route.query.kind) }
  for (const { filter } of meetingRelations) selected[filter] = query(filter)
  selected.organization_id ??= query('client_id')
  if (!calendar.value) {
    selected.from = query('from')
    selected.to = query('to')
  }
  return selected
})
const filterCount = computed(() => Object.values(criteria.value).filter(Boolean).length)
const expanded = ref(filterCount.value > 0 && !open.value)
const panel = useId()
function filter(values: Partial<MeetingQuery>) {
  void navigateTo({ query: { ...route.query, ...criteria.value, ...values, client_id: undefined, page: undefined } }, { replace: true })
}
function clearFilters() {
  filter(Object.fromEntries(Object.keys(criteria.value).map(key => [key, undefined])))
  expanded.value = false
}
const term = computed(() => query('q')?.trim().slice(0, 200) ?? '')
const search = ref(term.value)
watch(term, value => { search.value = value })
watch(search, (value, _, onCleanup) => {
  if (value.trim() === term.value) return
  const timer = setTimeout(() => filter({ q: value.trim() || undefined }), 200)
  onCleanup(() => clearTimeout(timer))
})
const filters = computed<MeetingQuery>(() => ({
  ...criteria.value, q: term.value || undefined,
  ...(calendar.value ? { ...meetingMonthRange(month.value), limit: 100, offset: 0 } : { limit: 30, offset: (page.value - 1) * 30 }),
}))
type MeetingPage = { items: MeetingSummary[], total: number }
const { data, status, error, refresh } = useOpsQuery(
  () => ['meetings', 'list', { ...filters.value, allPages: calendar.value }],
  async signal => {
    const params = filters.value
    const allPages = calendar.value
    const load = (offset: number) => request<MeetingPage>('/api/v1/meetings', { query: { ...params, offset }, signal })
    const result = await load(params.offset)
    if (!allPages) return result
    // A dense month must include the earliest days, even when it spans several API pages.
    const all = new Map(result.items.map(item => [item.id, item]))
    for (let offset = result.items.length; offset < result.total; ) {
      const next = await load(offset)
      if (!next.items.length) break
      for (const row of next.items) all.set(row.id, row)
      offset += next.items.length
    }
    return { items: [...all.values()], total: all.size }
  },
)
const total = computed(() => data.value?.total)
const pages = computed(() => Math.max(1, Math.ceil((total.value ?? 0) / filters.value.limit)))
watch(total, value => {
  if (!calendar.value && value !== undefined && page.value > pages.value) page.value = pages.value
})
const defaults = computed(() => {
  const values: Partial<MeetingInput> = { kind: criteria.value.kind, occurred_on: query('date') || today() }
  for (const item of meetingRelations) {
    const id = criteria.value[item.filter]
    if (id) values[item.input] = [id]
  }
  return values
})
async function created(item: MeetingDetail) {
  $opsQueryClient.setQueryData(['meetings', 'detail', item.id], item)
  void $opsQueryClient.invalidateQueries({ queryKey: ['meetings', 'list'] })
  const { modal, date, ...other } = route.query
  const retour = router.resolve({ path: '/meetings', query: other }).fullPath
  await navigateTo({ path: '/meetings/' + item.id, query: { retour } }, { replace: true })
}
</script>

<template>
  <OpsHeading title="Meetings">
    <OpsActionButton shortcut="N" icon="i-lucide-plus" short-label="Ajouter" label="Nouveau meeting" @click="show('nouveau-meeting')" />
  </OpsHeading>
  <OpsToolbar label="Rechercher et filtrer les meetings" stretch-actions>
    <OpsViewTabs v-model="view" :items="views" label="Affichage des meetings" />
    <template #actions>
      <OpsSearchInput v-model="search" label="Rechercher un meeting" placeholder="Titre, compte rendu, transcription…" width="standalone" :maxlength="200" clearable />
      <OpsFilterButton :count="filterCount" :open="expanded" :aria-expanded="expanded" :aria-controls="panel" @click="expanded = !expanded" />
    </template>
    <template #filters>
      <MeetingFilters v-if="expanded" :id="panel" :filters="criteria" :calendar="calendar" @change="filter" @reset="clearFilters" />
    </template>
  </OpsToolbar>
  <div v-if="calendar" class="mb-3 flex flex-wrap items-center justify-between gap-2">
    <h2 class="font-semibold text-highlighted first-letter:uppercase">{{ monthLabel(month + '-01') }}</h2>
    <div class="flex items-center gap-2">
      <UButton label="Aujourd’hui" color="neutral" variant="outline" size="sm" @click="changeMonth()" />
      <UFieldGroup>
        <UButton color="neutral" variant="outline" icon="i-lucide-chevron-left" aria-label="Mois précédent"
          :disabled="month === '0001-01'" @click="changeMonth(shiftMeetingMonth(month, -1))" />
        <UButton color="neutral" variant="outline" icon="i-lucide-chevron-right" aria-label="Mois suivant"
          :disabled="month === '9999-12'" @click="changeMonth(shiftMeetingMonth(month, 1))" />
      </UFieldGroup>
    </div>
  </div>
  <OpsState :pending="status === 'pending'" :error="error" @retry="refresh()">
    <MeetingCalendar v-if="calendar" :key="month" :month="month" :items="data?.items ?? []"
      @add="date => show('nouveau-meeting', undefined, { query: { date } })" />
    <template v-else>
      <MeetingList :items="data?.items ?? []" />
      <OpsState v-if="!data?.items.length" icon="i-lucide-calendar-days"
        :title="term || filterCount ? 'Aucun résultat' : 'Aucun meeting'"
        :empty="term || filterCount ? 'Essayez un autre terme ou modifiez les filtres.' : 'Ajoutez une réunion, un appel ou un point de suivi.'" />
      <OpsPagination v-model:page="page" label="Pagination des meetings" variant="standalone" :pages="pages"
        :has-more="page < pages && page * filters.limit <= 100_000" />
    </template>
  </OpsState>
  <OpsModal v-if="open" :open="open" :busy="busy" title="Nouveau meeting" variant="wide"
    @update:open="visible => { if (!visible) close({ date: undefined }) }">
    <template #body>
      <MeetingForm :defaults="defaults" @busy="busy = $event" @saved="created" @cancel="close({ date: undefined })" />
    </template>
  </OpsModal>
</template>
