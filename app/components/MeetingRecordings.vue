<script setup lang="ts">
import type { InlineFile } from '#shared/inline-attachments'
import { recordingKind, type MeetingRecording } from '~/utils/meeting-media'

const props = defineProps<{ files: InlineFile[] }>()
const emit = defineEmits<{ recording: [recording: MeetingRecording | null] }>()
const selected = ref<string>()
const tracks = computed(() => props.files.flatMap(file => {
  const kind = recordingKind(file)
  return kind ? [{ file, kind }] : []
}))
const active = computed(() => tracks.value.find(track => track.file.id === selected.value) ?? tracks.value[0])
const selectedId = computed({
  get: () => active.value?.file.id,
  set: (value: string | undefined) => { selected.value = value },
})
</script>

<template>
  <OpsPanel v-if="tracks.length" variant="flush" aria-label="Enregistrements du meeting" class="max-lg:order-first">
    <div v-if="active" class="p-3 sm:p-4">
      <div class="flex items-center gap-2">
        <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UIcon :name="active.kind === 'video' ? 'i-lucide-video' : 'i-lucide-audio-lines'" class="size-5" />
        </div>
        <div class="min-w-0 flex-1">
          <h2 class="text-sm font-semibold text-highlighted">
            {{ tracks.length > 1 ? 'Enregistrements (' + tracks.length + ')' : 'Enregistrement' }}
          </h2>
          <label v-if="tracks.length > 1" class="relative flex items-center gap-1 text-xs text-primary focus-within:ring-2">
            <span class="truncate" :title="active.file.name">{{ active.file.name }}</span>
            <UIcon name="i-lucide-chevrons-up-down" class="size-3.5 shrink-0" />
            <select v-model="selectedId" aria-label="Choisir un enregistrement"
              class="absolute inset-0 w-full cursor-pointer opacity-0">
              <option v-for="({ file }, index) in tracks" :key="file.id" :value="file.id">{{ index + 1 }}. {{ file.name }}</option>
            </select>
          </label>
          <p v-else class="truncate text-xs text-muted" :title="active.file.name">{{ active.file.name }}</p>
        </div>
        <UButton :href="active.file.url" download color="neutral" variant="ghost" icon="i-lucide-download"
          :aria-label="`Télécharger ${active.file.name}`" title="Télécharger l’enregistrement" />
      </div>
      <MeetingPlayer :key="active.file.id" :file="active.file" :kind="active.kind" class="mt-3"
        @media="emit('recording', $event && active ? { element: $event, file: active.file } : null)" />
    </div>
  </OpsPanel>
</template>
