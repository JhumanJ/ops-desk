<script setup lang="ts">
import { states, type Entry, type Resource } from '#shared/records'
definePageMeta({
  // Opening account settings must preserve search, filters and pagination.
  key: route => JSON.stringify([route.path, route.query.client_id, route.query.contact_id, route.query.organization_id]),
  validate: route => ['clients', 'tasks', 'contacts', 'organizations'].includes(String(route.params.collection)),
})
const route = useRoute()
const kind = route.params.collection as Resource
const directory = kind === 'contacts' || kind === 'organizations'
const tab = computed({ get: () => String(kind), set: (value: string) => { void navigateTo('/' + value) } })
const section = sections[kind]
useHead({ title: section.title })
const { search, query } = useFilterText()
const page = ref(1)
const limit = 30
const status = ref(kind === 'tasks' ? 'pending' : 'all')
const mine = ref(false)
const portfolio = ref('all')
const portfolioFilters = [
  { label: 'Toutes les organisations', value: 'all' },
  { label: 'Dans le portefeuille', value: 'true' },
  { label: 'Hors portefeuille', value: 'false' },
]
const session = useOpsSession()
const clientId = (kind === 'contacts' || kind === 'tasks') && typeof route.query.client_id === 'string' ? route.query.client_id : undefined
const contactId = kind === 'tasks' && typeof route.query.contact_id === 'string' ? route.query.contact_id : undefined
const organizationId = kind === 'contacts' && typeof route.query.organization_id === 'string' ? route.query.organization_id : undefined
const parent = useRecord(contactId ? 'contacts' : organizationId ? 'organizations' : 'clients', contactId ?? organizationId ?? clientId)
const statuses = [
  { value: 'all', label: 'Tous les statuts' },
  ...(kind === 'tasks' ? [{ value: 'pending', label: 'À traiter' }] : []),
  ...states[kind].map(value => ({ value, label: labels[value] })),
]
watch([query, status, mine, portfolio], () => { page.value = 1 }, { flush: 'sync' })
const { data, status: loading, error, refresh, isFetching } = useRecords(kind, () => ({
  q: query.value || undefined,
  status: status.value === 'all' ? undefined : status.value,
  client_id: clientId, contact_id: contactId, organization_id: organizationId,
  is_client: portfolio.value === 'all' ? undefined : portfolio.value,
  assignee_id: mine.value ? session.value?.id : undefined,
  limit, offset: (page.value - 1) * limit,
}))
const editor = shallowRef<{ record?: Entry }>()
function saved() {
  editor.value = undefined
  void refresh()
}
</script>

<template>
  <div class="space-y-5 sm:space-y-7">
    <header class="flex justify-between gap-3 items-center">
      <div class="flex items-center gap-3">
        <h1>{{ directory ? 'Contacts' : section.title }}</h1>
        <UBadge v-if="data" color="neutral" variant="soft" class="rounded-full tabular-nums">{{ data.total }}</UBadge>
      </div>
      <ShortcutHint shortcut="N" :text="section.newLabel">
        <UButton :aria-label="section.newLabel" icon="i-lucide-plus" @click="editor = {}">
          <span class="max-[380px]:hidden">{{ section.newLabel }}</span>
          <span class="min-[381px]:hidden">Ajouter</span>
        </UButton>
      </ShortcutHint>
    </header>
    <div class="flex items-center gap-2 flex-wrap">
      <OpsViewTabs v-if="directory" v-model="tab" label="Annuaire" :items="[
        { label: 'Personnes', value: 'contacts', icon: 'i-lucide-users' },
        { label: 'Organisations', value: 'organizations', icon: 'i-lucide-building' },
      ]" />
      <OpsSearchInput v-model="search" label="Rechercher" :maxlength="200" clearable />
      <USelect v-if="kind === 'organizations'" v-model="portfolio" :items="portfolioFilters" aria-label="Filtrer par portefeuille" class="max-w-full" />
      <USelect v-model="status" :items="statuses" aria-label="Filtrer par statut" class="min-w-32" />
      <UButton v-if="kind === 'tasks'" :color="mine ? 'primary' : 'neutral'" :variant="mine ? 'soft' : 'outline'"
        icon="i-lucide-user-round" label="Mes tâches" :aria-pressed="mine" @click="mine = !mine" />
      <UButton v-if="clientId || organizationId || contactId" :to="'/' + kind" variant="soft" trailing-icon="i-lucide-x"
        :label="parent.data.value ? entryName(parent.data.value) : 'Retirer le filtre'" />
    </div>
    <OpsState :pending="loading === 'pending'" :error="error" @retry="refresh">
      <div>
        <div v-if="directory && data?.items.length" class="hidden md:grid directory-columns px-5 py-2 text-xs font-medium text-muted">
          <span>{{ kind === 'contacts' ? 'Personne' : 'Organisation' }}</span>
          <span>{{ kind === 'contacts' ? 'Organisation' : 'Portefeuille' }}</span>
          <span>E-mail</span><span>Téléphone</span>
        </div>
        <OpsListTransition tag="ul" variant="panel" class="overflow-hidden">
          <template v-for="row in data?.items" :key="row.id">
            <DirectoryRow v-if="row.kind === 'organizations' || row.kind === 'contacts'" :item="row" @edit="editor = { record: row }" />
            <RecordRow v-else :item="row" @edit="editor = { record: row }" @changed="refresh" />
          </template>
        </OpsListTransition>
        <OpsState v-if="!data?.items.length" :icon="section.icon" title="Aucun résultat"
          :empty="query || mine || portfolio !== 'all' || clientId || organizationId || contactId || status !== 'all' ? 'Changez les filtres ou créez une fiche.' : section.empty" />
        <OpsPagination v-model:page="page" :disabled="isFetching" :has-more="(data?.total ?? 0) > page * limit"
          label="Pagination" variant="standalone" :pages="Math.ceil((data?.total ?? 0) / limit)" />
      </div>
    </OpsState>
    <RecordEditor v-if="editor" :kind="kind" :record="editor.record" :client-id="clientId" :contact-id="contactId" :organization-id="organizationId"
      @close="editor = undefined" @saved="saved" />
  </div>
</template>
