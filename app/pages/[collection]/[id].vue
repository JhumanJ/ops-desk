<script setup lang="ts">
import type { Changes, Resource } from '#shared/records'
definePageMeta({
  key: route => route.path,
  validate: route => ['clients','tasks','contacts','organizations'].includes(String(route.params.collection)),
})
const route = useRoute()
const kind = route.params.collection as Resource
const id = String(route.params.id)
const { data: item, status, error, refresh } = useRecord(kind, id)
const edit = ref(false)
const { busy, error: promotionError, run } = useOpsMutation()
async function promote() {
  const version = item.value?.version
  const created = await run(() => $fetch('/api/v1/organizations/' + id + '/client', {
    method: 'POST', body: { version },
  }), 'Organisation ajoutée aux clients')
  if (created) await navigateTo('/clients/' + id)
}
const request = useRequestFetch()
const log = useOpsQuery([kind, id, 'activity'], signal => request<Changes>('/api/v1/' + kind + '/' + id + '/activity', { signal }))
const notes = computed(() => item.value?.kind === 'tasks' ? item.value.description : item.value?.notes)
useHead({ title: () => item.value ? entryName(item.value) : sections[kind].title })
function saved() {
  edit.value = false
  void refresh()
  void log.refresh()
}
const fieldNames: Record<string, string> = {
  name: 'nom', website: 'site web', notes: 'notes', title: 'titre', description: 'description', due_on: 'échéance',
  status: 'statut', email: 'e-mail', phone: 'téléphone', role: 'fonction', client_id: 'client', contact_id: 'contact',
  assignee_id: 'responsable', organization_id: 'organisation', secondary_emails: 'e-mails secondaires',
  secondary_phones: 'téléphones secondaires', is_client: 'portefeuille',
}
</script>

<template>
  <div class="space-y-6 max-w-4xl">
    <UButton :to="'/' + kind" variant="link" color="neutral" class="px-0" icon="i-lucide-arrow-left" :label="sections[kind].title" />
    <OpsState :pending="status === 'pending'" :error="error" @retry="refresh">
      <template v-if="item">
        <header class="flex gap-4 justify-between items-start">
          <div class="min-w-0 space-y-3">
            <h1 class="wrap-anywhere">{{ entryName(item) }}</h1>
            <RecordStatus :status="item.status" />
          </div>
          <div class="flex flex-wrap justify-end gap-2">
            <UButton v-if="item.kind === 'organizations' && !item.is_client" label="Ajouter aux clients"
              icon="i-lucide-user-plus" :loading="busy" @click="promote" />
            <UButton v-if="item.kind === 'organizations' && item.is_client" label="Voir le client" :to="'/clients/' + item.id" />
            <UButton icon="i-lucide-pencil" color="neutral" variant="outline" label="Modifier" :disabled="busy" @click="edit = true" />
          </div>
        </header>
        <UAlert v-if="promotionError" color="error" :title="promotionError" />
        <section class="sheet p-5 space-y-4">
          <h2>Informations</h2>
          <div class="flex flex-wrap gap-2 items-center">
            <template v-if="item.kind === 'clients' || item.kind === 'organizations'">
              <UButton :to="'/contacts?organization_id=' + item.id"  variant="soft" icon="i-lucide-contact-round" label="Contacts" />
              <UButton v-if="item.kind === 'clients'" :to="'/tasks?client_id=' + item.id"  variant="soft" icon="i-lucide-list-checks" :label="'Tâches · ' + item.open_tasks + ' à traiter'" />
              <a v-if="item.website" :href="item.website" rel="noopener noreferrer" target="_blank" class="break-all text-primary underline">{{ item.website }}</a>
            </template>
            <template v-else>
              <UButton v-if="item.client_id" :to="'/clients/' + item.client_id" variant="soft" icon="i-lucide-building-2" :label="item.client_name ?? 'Client'" />
              <template v-if="item.kind === 'contacts'">
                <UButton :to="'/tasks?contact_id=' + item.id" variant="soft" icon="i-lucide-list-checks" label="Tâches" />
                <span v-if="item.role" class="break-all">{{ item.role }}</span>
                <UButton v-if="item.organization_id && !item.client_id" :to="'/organizations/' + item.organization_id"
                  variant="soft" icon="i-lucide-building" :label="item.organization_name || 'Organisation'" />
              </template>
              <template v-else>
                <UButton v-if="item.contact_id" :to="'/contacts/' + item.contact_id" variant="soft" icon="i-lucide-contact-round" :label="item.contact_name ?? 'Contact'" />
                <span>{{ item.assignee_name || 'Non attribuée' }}</span>
                <span v-if="item.due_on">· Échéance le {{ dateLabel(item.due_on) }}</span>
              </template>
            </template>
          </div>
          <div v-if="item.kind !== 'tasks' && (item.email || item.phone)" class="flex flex-wrap gap-x-5 gap-y-2">
            <a v-for="email in [item.email,...item.secondary_emails].filter(Boolean)" :key="email!" class="break-all text-primary hover:underline" :href="'mailto:' + email">{{ email }}</a>
            <a v-for="phone in [item.phone,...item.secondary_phones].filter(Boolean)" :key="phone!" class="break-all hover:text-primary" :href="'tel:' + phone">{{ phone }}</a>
          </div>
          <MarkdownPreview v-if="notes" :markdown="notes" />
          <p v-else class="text-muted">Aucune note.</p>
        </section>
        <RelatedMeetings :scope="item.kind === 'tasks' ? 'task_id' : item.kind === 'contacts' ? 'contact_id' : item.kind === 'clients' ? 'client_id' : 'organization_id'" :id="id" />
        <RecordEditor v-if="edit" :kind="kind" :record="item" @close="edit = false" @saved="saved" />
      </template>
    </OpsState>
    <section v-if="item" class="space-y-3">
      <h2>Historique</h2>
      <OpsState :pending="log.status.value === 'pending'" :error="log.error.value" @retry="log.refresh()">
        <OpsListTransition tag="ol" variant="panel">
          <li v-for="change in log.data.value" :key="change.version" class="px-5 py-3 space-y-1">
            <p class="font-medium wrap-anywhere">{{ change.author }}<span v-if="change.agent"> · Agent {{ change.agent }}</span></p>
            <p class="text-muted text-xs">{{ dateLabel(change.created_at) }} · {{ change.version === 1 ? 'Création' : change.fields.map(f => fieldNames[f] ?? f).join(', ') }}</p>
          </li>
        </OpsListTransition>
      </OpsState>
    </section>
  </div>
</template>
