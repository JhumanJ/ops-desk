<script setup lang="ts">
import { inlineFileUrl, type InlineFile } from '#shared/inline-attachments'
import { meetingTranscriptMaxLength } from '#shared/meetings'
import { recordingKind, type MeetingRecording } from '~/utils/meeting-media'
import { matchingRecording, transcriptCandidate, transcriptFile } from '~/utils/transcript-playback'

const props = defineProps<{ text: string, files: InlineFile[], recording: MeetingRecording | null }>()
const source = defineModel<string>('source')
const files = computed(() => props.files.filter(transcriptCandidate))
const hasText = computed(() => Boolean(props.text.trim()))
const file = computed(() => {
  const chosen = files.value.find(item => item.id === source.value)
  if (chosen || hasText.value) return chosen
  const track = props.recording?.file
  const paired = track && files.value.find(item => transcriptFile(item) && matchingRecording(item.name, track.name))
  return paired ?? files.value.find(transcriptFile)
})
const wrongRecording = computed(() => {
  const name = file.value?.name
  const track = props.recording?.file
  return name && track && !matchingRecording(name, track.name)
    && props.files.some(item => recordingKind(item) && matchingRecording(name, item.name))
})
function fileError(message: string) {
  return createError({ data: { message } })
}
const { data, error, status, refresh } = useOpsQuery(
  () => ['inline-attachments', 'transcript', file.value?.id],
  async signal => {
    const item = file.value!
    if (item.size_bytes > 4 * meetingTranscriptMaxLength) throw fileError('This file is too large to display here.')
    const raw = await $fetch<string>(inlineFileUrl(item.id), { signal, responseType: 'text' })
    if (raw.length > meetingTranscriptMaxLength) throw fileError('This transcript is too long to display here.')
    if (raw.includes('\u0000')) throw fileError('This file does not contain readable UTF-8 text.')
    return raw
  },
  { enabled: () => Boolean(file.value), server: false },
)
const raw = computed(() => file.value ? data.value : props.text)
</script>

<template>
  <div class="space-y-3">
    <select v-if="files.length && (hasText || files.length > 1)"
      :value="file?.id ?? ''" aria-label="Transcript source"
      class="w-full truncate rounded-md bg-default px-2 py-1.5 text-sm ring ring-inset ring-accented focus:outline-primary"
      @change="source = ($event.target as HTMLSelectElement).value">
      <option v-if="hasText" value="">Meeting transcript</option>
      <option v-for="item in files" :key="item.id" :value="item.id">{{ item.name }}</option>
    </select>
    <p v-else-if="file" class="truncate text-xs text-muted" :title="file.name">{{ file.name }}</p>
    <OpsState :pending="!!file && (status === 'idle' || status === 'pending')" :error="error"
      :empty="file && !raw?.trim() ? 'Empty file.' : undefined" empty-variant="column" @retry="refresh()">
      <p v-if="wrongRecording" role="status" class="text-xs text-muted">This transcript belongs to a different recording of this meeting.</p>
      <MeetingTranscriptReader v-if="raw" :key="file?.id ?? 'meeting'" :raw="raw" :media="wrongRecording ? null : recording?.element ?? null"
        :json="file?.name.toLowerCase().endsWith('.json')" />
    </OpsState>
  </div>
</template>
