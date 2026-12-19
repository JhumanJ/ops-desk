<script setup lang="ts">
import {
  meetingInput, meetingNotesMaxLength, meetingPatchInput, meetingTranscriptMaxLength,
  type MeetingDetail, type MeetingInput, type MeetingKind,
} from '#shared/meetings'
import { meetingKindOptions, meetingRelations } from '~/utils/meeting-display'
import { directoryChanges } from '~/utils/directory-form'

const props = defineProps<{ meeting?: MeetingDetail, defaults?: Partial<MeetingInput>, editTranscript?: boolean }>()
const emit = defineEmits<{ saved: [value: MeetingDetail], cancel: [], busy: [value: boolean] }>()
const { error, busy: saving, run } = useOpsMutation({ showPendingToast: false })
const uploading = ref(false)
const busy = computed(() => saving.value || uploading.value)
watch(busy, value => emit('busy', value), { flush: 'sync' })
onScopeDispose(() => { if (busy.value) emit('busy', false) })

const original = props.meeting
const form = ref({
  title: original?.title ?? '',
  occurred_on: (original ? original.occurred_on : props.defaults?.occurred_on) ?? '',
  start_time: original?.start_time ?? '',
  duration: original?.duration_minutes?.toString() ?? '',
  kind: (original?.kind ?? props.defaults?.kind ?? 'meeting') as MeetingKind,
  notes: original?.notes ?? '',
  transcript: original?.transcript ?? '',
  source_url: original?.source_url ?? '',
  organization_ids: [...(original?.organization_ids ?? props.defaults?.organization_ids ?? [])],
  contact_ids: original?.contacts.map(item => item.id) ?? [...(props.defaults?.contact_ids ?? [])],
  participant_ids: original?.participants.map(item => item.id) ?? [...(props.defaults?.participant_ids ?? [])],
  task_ids: original?.tasks.map(item => item.id) ?? [...(props.defaults?.task_ids ?? [])],
})
const files = ref([...(original?.attachments ?? [])])
const { data: options, status, error: loadError, refresh } = useMeetingOptions()
const fields = computed(() => meetingRelations.map(field => {
  const pool = new Map((options.value?.[field.key] ?? []).map(item => [item.id, item]))
  for (const item of original?.[field.key] ?? []) {
    if (!pool.has(item.id)) pool.set(item.id, item)
  }
  return {
    ...field,
    items: [...pool.values()].map(item => ({
      value: item.id, label: item.name,
      description: item.description ?? undefined,
    })),
  }
}))
const extra = ref(!!form.value.source_url)
const preview = ref(false)
const transcript = ref(props.editTranscript)
const plainText = computed(() => form.value.notes.length > 100_000)
const submitLabel = original ? 'Enregistrer' : 'Créer le meeting'

function values(): MeetingInput {
  const { duration, ...draft } = form.value
  return {
    ...draft, title: draft.title.trim(), occurred_on: draft.occurred_on || null, start_time: draft.start_time || null,
    duration_minutes: duration === '' ? null : Number(duration), source_url: draft.source_url.trim() || null,
    attachment_ids: files.value.map(item => item.id),
  }
}
const initial = values()
for (const { input } of meetingRelations) initial[input] = [...form.value[input]]

async function save() {
  if (busy.value) return
  const body = original ? directoryChanges(values(), initial) : values()
  if (original && !Object.keys(body).length) return emit('cancel')
  const payload = original ? meetingPatchInput.safeParse({ ...body, version: original.version }) : meetingInput.safeParse(body)
  if (!payload.success) {
    error.value = payload.error.issues[0]?.message ?? 'Vérifiez les champs du meeting.'
    return
  }
  const saved = await run(() => original
    ? $fetch<MeetingDetail>(`/api/v1/meetings/${original.id}`, { method: 'PATCH', body: payload.data })
    : $fetch<MeetingDetail>('/api/v1/meetings', { method: 'POST', body: payload.data }),
  original ? 'Meeting mis à jour' : 'Meeting créé')
  if (saved) emit('saved', saved)
}
</script>

<template>
  <form :aria-busy="busy" class="space-y-4" @submit.prevent="save">
    <fieldset class="min-w-0 space-y-4" :disabled="busy">
      <UFormField label="Titre" required>
        <UInput v-model="form.title" class="w-full" maxlength="500" required autofocus placeholder="Objet du meeting" />
      </UFormField>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-[1.2fr_1fr_0.85fr_1.2fr]">
        <UFormField label="Date" class="min-w-0">
          <UInput v-model="form.occurred_on" type="date" class="w-full" :ui="{ base: 'min-w-0' }" />
        </UFormField>
        <UFormField label="Heure de Paris" class="min-w-0">
          <UInput v-model="form.start_time" type="time" class="w-full" :ui="{ base: 'min-w-0' }" />
        </UFormField>
        <UFormField label="Durée (min)" class="min-w-0">
          <UInput v-model="form.duration" type="number" min="1" max="10080" step="1" placeholder="30" class="w-full" />
        </UFormField>
        <UFormField label="Type" class="min-w-0">
          <USelect v-model="form.kind" :items="meetingKindOptions" class="w-full" />
        </UFormField>
      </div>
      <OpsState :pending="status === 'pending'" :error="loadError" @retry="refresh()">
        <div class="grid min-w-0 gap-3 sm:grid-cols-2">
          <UFormField v-for="field in fields" :key="field.key" class="min-w-0" :label="field.label">
            <USelectMenu v-model="form[field.input]" :items="field.items" value-key="value" multiple :disabled="busy"
              :icon="field.icon" class="w-full min-w-0" :ui="{ content: 'min-w-[min(18rem,calc(100vw-2rem))]' }"
              :filter-fields="['label', 'description']" :search-input="{ placeholder: 'Rechercher…' }"
              :placeholder="field.key === 'organizations' ? 'Organisation ou client' : 'Ajouter…'">
              <template #empty>Aucun résultat</template>
            </USelectMenu>
          </UFormField>
          <UFormField v-if="extra" label="Lien source" class="min-w-0 sm:col-span-2">
            <UInput v-model="form.source_url" type="url" maxlength="2048" placeholder="https://" class="w-full" />
          </UFormField>
        </div>
        <UButton type="button" color="neutral" variant="link" size="xs" class="mt-1 px-0"
          label="Lien source" :aria-expanded="extra" :icon="extra ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
          @click="extra = !extra" />
      </OpsState>
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1">
          <UFieldGroup>
            <UButton type="button" size="sm" label="Compte rendu" color="neutral" :variant="transcript ? 'outline' : 'soft'"
              :aria-pressed="!transcript" @click="transcript = false" />
            <UButton type="button" size="sm" label="Transcription" color="neutral" :variant="transcript ? 'soft' : 'outline'"
              :aria-pressed="transcript" @click="transcript = true" />
          </UFieldGroup>
          <UButton v-if="!transcript" type="button" size="xs" color="neutral" variant="ghost" :aria-pressed="preview"
            :label="preview ? 'Écrire' : 'Aperçu'" :icon="preview ? 'i-lucide-pencil' : 'i-lucide-eye'" @click="preview = !preview" />
        </div>
        <UTextarea v-if="transcript" v-model="form.transcript" aria-label="Transcription" placeholder="Coller la transcription du meeting…"
          :rows="9" :maxlength="meetingTranscriptMaxLength" class="w-full" />
        <div v-else-if="preview" class="min-h-36 overflow-auto rounded-md border border-default p-3 text-sm">
          <MarkdownPreview v-if="form.notes" :markdown="form.notes" />
          <p v-else class="text-muted">Aucun compte rendu.</p>
        </div>
        <UTextarea v-else-if="plainText" v-model="form.notes" aria-label="Compte rendu" :rows="9" :maxlength="meetingNotesMaxLength" class="w-full" />
        <MentionComposer v-else v-model="form.notes" aria-label="Compte rendu" :disabled="busy" :rows="6" class="w-full"
          placeholder="Décisions, prochaines étapes… Utilisez @ pour mentionner une personne ou une fiche." :maxlength="meetingNotesMaxLength" />
        <p v-if="transcript" class="text-xs text-muted">
          Conservez les repères comme [00:30] pour synchroniser la lecture. Vous pouvez aussi joindre un fichier SRT, VTT, TXT ou JSON à segments.
          Pour un fichier TXT ou JSON, incluez « transcript » dans son nom pour l’ouvrir automatiquement.
        </p>
      </div>
      <MeetingFiles v-model:files="files" editable :disabled="busy" @uploading="uploading = $event" />
    </fieldset>
    <UAlert v-if="error" color="error" variant="subtle" :title="error" />
    <div class="flex justify-end gap-2">
      <UButton label="Annuler" color="neutral" variant="ghost" :disabled="busy" @click="emit('cancel')" />
      <ShortcutHint shortcut="Enter">
        <UButton type="submit" :label="submitLabel" :loading="saving" :disabled="busy" />
      </ShortcutHint>
    </div>
  </form>
</template>
