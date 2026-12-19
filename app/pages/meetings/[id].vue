<script setup lang="ts">
import { meetingKindLabels, type MeetingDetail } from '#shared/meetings'
import { meetingDuration, meetingIcons, meetingRelations, meetingResourceLink } from '~/utils/meeting-display'
import { recordingKind, type MeetingRecording } from '~/utils/meeting-media'
import { transcriptFile, transcriptCandidate } from '~/utils/transcript-playback'

definePageMeta({ key: route => route.path })
const route = useRoute()
const request = useRequestFetch()
const { $opsQueryClient } = useNuxtApp()
const id = String(route.params.id)
const back = computed(() => {
  const path = typeof route.query.retour === 'string' ? route.query.retour : undefined
  return path?.startsWith('/meetings?') ? path : '/meetings'
})
const key = ['meetings', 'detail', id]
const { data: meeting, status, error, refresh, suspense } = useOpsQuery(
  key, signal => request<MeetingDetail>(`/api/v1/meetings/${encodeURIComponent(id)}`, { signal }),
)
const missing = computed(() => (error.value as { statusCode?: number } | null)?.statusCode === 404)
if (import.meta.server) {
  await suspense()
  if (missing.value) setResponseStatus(404)
}
useHead({ title: () => meeting.value?.title ?? 'Meeting' })
const tabs = [
  { label: 'Compte rendu', value: 'notes', icon: 'i-lucide-align-left' },
  { label: 'Transcription', value: 'transcription', icon: 'i-lucide-audio-lines' },
]
const recording = shallowRef<MeetingRecording | null>(null)
const transcriptSource = ref<string>()
const hasNotes = computed(() => Boolean(meeting.value?.notes.trim()))
const hasTranscript = computed(() => Boolean(meeting.value?.transcript.trim() || meeting.value?.attachments.some(file =>
  transcriptFile(file) || (file.id === transcriptSource.value && transcriptCandidate(file)))))
const view = computed({
  get: () => hasTranscript.value && (!hasNotes.value || route.query.vue === 'transcription') ? 'transcription' : 'notes',
  set: (value: string) => {
    void navigateTo({ query: { ...route.query, vue: value === 'notes' ? undefined : value } }, { replace: true })
  },
})
function openTranscript(id: string) {
  transcriptSource.value = id
  view.value = 'transcription'
}
const sections = computed(() => meetingRelations.filter(field => meeting.value?.[field.key].length))
const hasRelations = computed(() => Boolean(sections.value.length))
const schedule = computed(() => {
  const item = meeting.value
  return item && [item.occurred_on && dateLabel(item.occurred_on), item.start_time,
    meetingDuration(item.duration_minutes)].filter(Boolean).join(' · ')
})
const otherFiles = computed(() => meeting.value?.attachments.filter(file => !recordingKind(file)) ?? [])
const { open, mode, show, close } = useRouteModal(['modifier-meeting', 'supprimer-meeting'])
const editing = ref(false)
const { busy: deleting, error: deleteError, run } = useOpsMutation({ showPendingToast: false })
watch(mode, () => { deleteError.value = '' })
function saved(item: MeetingDetail) {
  $opsQueryClient.setQueryData(key, item)
  void $opsQueryClient.invalidateQueries({ queryKey: ['meetings', 'list'] })
  void close()
}
async function deleteMeeting() {
  const deleted = await run(async () => {
    await $fetch<void>(`/api/v1/meetings/${encodeURIComponent(id)}`, { method: 'DELETE', body: { version: meeting.value!.version } })
    return true
  }, 'Meeting supprimé')
  if (!deleted) return
  void $opsQueryClient.invalidateQueries({ queryKey: ['meetings', 'list'] })
  await navigateTo(back.value, { replace: true })
  $opsQueryClient.removeQueries({ queryKey: key })
}
</script>

<template>
  <div class="mx-auto max-w-6xl">
    <OpsHeading :title="meeting?.title ?? 'Meeting'" :back="{ to: back, label: 'Tous les meetings' }">
      <template v-if="meeting" #meta>
        <UBadge color="neutral" size="sm" variant="subtle" :icon="meetingIcons[meeting.kind]" :label="meetingKindLabels[meeting.kind]" />
        <span v-if="schedule" class="text-sm text-muted">{{ schedule }}</span>
      </template>
      <template v-if="meeting">
        <OpsActionButton label="Modifier" icon="i-lucide-pencil" color="neutral" variant="outline" mobile="label" @click="show('modifier-meeting')" />
        <OpsRowMenu label="Actions du meeting" always-visible size="md" :items="[
          { label: 'Supprimer…', icon: 'i-lucide-trash-2', color: 'error', onSelect: () => show('supprimer-meeting') },
        ]" />
      </template>
    </OpsHeading>
    <OpsState v-if="meeting && error" :error="error" @retry="refresh()" />
    <OpsState :pending="status === 'pending' && !meeting" :error="missing || meeting ? undefined : error"
      :empty="missing ? 'Ce meeting est introuvable.' : undefined" @retry="refresh()">
      <div v-if="meeting" class="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start">
        <div class="contents min-w-0 lg:flex lg:flex-1 lg:flex-col lg:gap-4">
          <OpsPanel v-if="hasNotes || hasTranscript" aria-label="Contenu du meeting">
            <template v-if="hasNotes && hasTranscript" #header>
              <OpsViewTabs v-model="view" :items="tabs" label="Contenu du meeting" />
            </template>
            <MarkdownPreview v-if="view === 'notes'" :markdown="meeting.notes" class="text-sm" />
            <MeetingTranscript v-else v-model:source="transcriptSource" :text="meeting.transcript" :files="meeting.attachments" :recording="recording" />
          </OpsPanel>
          <OpsPanel v-if="otherFiles.length" :title="`Pièces jointes (${otherFiles.length})`">
            <MeetingFiles :files="otherFiles" read-transcript @transcript="openTranscript" />
          </OpsPanel>
          <MeetingComments class="max-lg:order-last" :meeting-id="meeting.id" />
        </div>
        <aside class="contents min-w-0 lg:sticky lg:top-4 lg:block lg:w-72 lg:shrink-0 lg:space-y-4 lg:empty:hidden xl:w-84">
          <MeetingRecordings :files="meeting.attachments" @recording="recording = $event" />
          <OpsPanel v-if="hasRelations || meeting.author_name || meeting.source_url" :title="hasRelations ? 'Participants et liens' : undefined">
            <dl v-if="hasRelations || meeting.author_name" class="space-y-4 text-sm">
              <div v-for="field in sections" :key="field.key">
                <dt class="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon :name="field.icon" class="size-3.5" />{{ field.label }}
                </dt>
                <dd>
                  <OpsListTransition tag="ul" class="space-y-1.5">
                    <li v-for="item in meeting[field.key]" :key="item.id" class="flex items-start justify-between gap-2">
                      <NuxtLink :to="meetingResourceLink(field.key, item)" class="min-w-0 wrap-anywhere text-primary hover:underline">{{ item.name }}</NuxtLink>
                      <NuxtLink v-if="field.key === 'organizations' && item.client_id" :to="`/clients/${item.client_id}`"
                        class="shrink-0 text-xs text-muted hover:text-primary" :aria-label="`Ouvrir la fiche client de ${item.name}`">
                        Client <UIcon name="i-lucide-arrow-up-right" class="size-3" />
                      </NuxtLink>
                    </li>
                  </OpsListTransition>
                </dd>
              </div>
              <div v-if="meeting.author_name">
                <dt class="mb-1 text-xs text-muted">Créé par</dt>
                <dd>{{ meeting.author_name }}</dd>
              </div>
            </dl>
            <UButton v-if="meeting.source_url" :href="meeting.source_url" target="_blank" rel="noopener noreferrer"
              label="Voir la source" trailing-icon="i-lucide-arrow-up-right"
              size="sm" color="neutral" variant="outline" :class="{ 'mt-4': hasRelations || meeting.author_name }" />
          </OpsPanel>
        </aside>
      </div>
    </OpsState>
    <OpsModal v-if="meeting && mode === 'modifier-meeting'" v-model:open="open" title="Modifier le meeting" variant="wide" :busy="editing">
      <template #body>
        <MeetingForm :meeting="meeting" :edit-transcript="view === 'transcription'" @busy="editing = $event" @saved="saved" @cancel="close()" />
      </template>
    </OpsModal>
    <OpsModal v-if="meeting && mode === 'supprimer-meeting'" v-model:open="open" title="Supprimer le meeting" :busy="deleting">
      <template #body>
        <p class="wrap-anywhere text-sm">Supprimer définitivement « {{ meeting.title }} » et ses commentaires ?</p>
        <UAlert v-if="deleteError" class="mt-3" color="error" variant="subtle" :title="deleteError" />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" label="Annuler" :disabled="deleting" @click="close()" />
        <UButton color="error" label="Supprimer" :loading="deleting" @click="deleteMeeting" />
      </template>
    </OpsModal>
  </div>
</template>
