<script setup lang="ts">
import type { MeetingComment } from '#shared/meetings'
const props = defineProps<{ meetingId: string, parentId?: string, current?: MeetingComment }>()
const emit = defineEmits<{ cancel: [], saved: [] }>()
const original = props.current
const body = ref(original?.body || '')
const files = ref([...(original?.attachments ?? [])])
const uploading = ref(false)
const { busy: saving, error, run } = useOpsMutation({ showPendingToast: false })
const busy = computed(() => saving.value || uploading.value)
const label = original ? 'Enregistrer' : props.parentId ? 'Publier la réponse' : 'Commenter'
const placeholder = props.parentId ? 'Votre réponse' : 'Ajouter un commentaire'

async function save() {
  if (busy.value || (!body.value.trim() && !files.value.length)) return
  const url = '/api/v1/meetings/' + props.meetingId + '/comments'
  const result = await run(() => $fetch<MeetingComment>(original ? url + '/' + original.id : url, {
    method: original ? 'PATCH' : 'POST',
    body: { body: body.value, attachment_ids: files.value.map(file => file.id), parent_id: props.parentId, version: original?.version },
  }), original ? 'Commentaire modifié' : 'Commentaire publié')
  if (result) {
    body.value = ''
    files.value = []
    emit('saved')
  }
}
</script>

<template>
  <form class="space-y-2" :aria-busy="busy" @submit.prevent="save">
    <MentionComposer v-model="body" :disabled="busy" :rows="3" maxlength="20000" :aria-label="placeholder"
      :placeholder="placeholder + '…'" :autofocus="Boolean(current || parentId)" />
    <div class="flex flex-wrap gap-2 items-end justify-between">
      <MeetingFiles v-model:files="files" editable compact :disabled="busy" @uploading="uploading = $event" />
      <div class="flex ms-auto gap-2">
        <UButton v-if="current || parentId" label="Annuler" color="neutral" variant="ghost" :disabled="busy" @click="emit('cancel')" />
        <ShortcutHint shortcut="Enter" :text="label">
          <UButton type="submit" size="sm" :label="label" :loading="saving" :disabled="busy || (!body.trim() && !files.length)" />
        </ShortcutHint>
      </div>
    </div>
    <UAlert v-if="error" color="error" :title="error" />
  </form>
</template>
