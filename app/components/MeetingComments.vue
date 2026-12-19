<script setup lang="ts">
import type { MeetingComment } from '#shared/meetings'
const props = defineProps<{ meetingId: string }>()
const request = useRequestFetch()
const session = useOpsSession()
const url = '/api/v1/meetings/' + props.meetingId + '/comments'
const { data, status, error, refresh } = useOpsQuery(
  ['meetings', 'comments', props.meetingId], signal => request<MeetingComment[]>(url, { signal }),
)
const groups = computed(() => {
  const replies = new Map<string,MeetingComment[]>()
  for (const comment of data.value ?? []) {
    if (!comment.parent_id) continue
    if (!replies.has(comment.parent_id)) replies.set(comment.parent_id,[])
    replies.get(comment.parent_id)!.push(comment)
  }
  return (data.value ?? []).filter(c => !c.parent_id).map(c => [c,...replies.get(c.id) ?? []])
})
const editing = ref<string>()
const replying = ref<string>()
const deleting = ref<MeetingComment>()
const { busy, run, error: removeError } = useOpsMutation()
async function remove(comment: MeetingComment) {
  const removed = await run(() => $fetch(url + '/' + comment.id, {
    method: 'DELETE', body: { version: comment.version },
  }), 'Commentaire supprimé')
  if (removed) {
    deleting.value = undefined
    await refresh()
  }
}
</script>

<template>
  <div class="min-w-0 w-full space-y-3">
    <MeetingCommentForm :meeting-id="meetingId" @saved="refresh()" />
    <OpsState v-if="status === 'pending' || error" :pending="status === 'pending'" :error="error" @retry="refresh()" />
    <OpsListTransition tag="ul" variant="divided">
      <li v-for="group in groups" :key="group[0]!.id" class="space-y-3 py-3">
        <article v-for="comment in group" :key="comment.id" class="space-y-2 text-sm" :class="{ 'ms-6 ps-3 border-s border-default': comment.parent_id }">
          <header class="flex items-center gap-2">
            <UAvatar :alt="comment.author" size="xs" />
            <strong class="truncate font-medium">{{ comment.author }}{{ comment.agent ? ' · ' + comment.agent : '' }}</strong>
            <time :datetime="comment.created_at" class="text-xs text-muted ms-auto shrink-0">{{ dateLabel(comment.created_at.slice(0,10)) }}</time>
            <OpsRowMenu v-if="comment.author_id === session?.id && !comment.agent_id && editing !== comment.id"
              label="Actions du commentaire" :items="[
                { label: 'Modifier', icon: 'i-lucide-pencil', onSelect: () => editing = comment.id },
                { label: 'Supprimer…', icon: 'i-lucide-trash-2', color: 'error', disabled: !comment.parent_id && group.length > 1, onSelect: () => deleting = comment },
              ]" />
          </header>
          <MeetingCommentForm v-if="editing === comment.id" :meeting-id="meetingId" :current="comment" @cancel="editing = undefined"
            @saved="editing = undefined; refresh()" />
          <template v-else>
            <MarkdownPreview v-if="comment.body" :markdown="comment.body" />
            <MeetingFiles v-if="comment.attachments.length" :files="comment.attachments" />
          </template>
        </article>
        <MeetingCommentForm v-if="replying === group[0]!.id" :meeting-id="meetingId" :parent-id="replying" @cancel="replying = undefined"
          @saved="replying = undefined; refresh()" />
        <UButton v-else variant="link" color="neutral" size="xs" label="Répondre" @click="replying = group[0]!.id" />
      </li>
    </OpsListTransition>
    <OpsModal v-if="deleting" :open="true" :busy="busy" title="Supprimer ce commentaire ?" @update:open="deleting = undefined">
      <template #body>
        <p>Les pièces jointes de ce commentaire seront également supprimées.</p>
        <UAlert v-if="removeError" color="error" :title="removeError" />
      </template>
      <template #footer>
        <UButton label="Annuler" color="neutral" variant="ghost" :disabled="busy" @click="deleting = undefined" />
        <UButton label="Supprimer" color="error" :loading="busy" @click="remove(deleting)" />
      </template>
    </OpsModal>
  </div>
</template>
