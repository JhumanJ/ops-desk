<script setup lang="ts">
import { transcriptCandidate } from '~/utils/transcript-playback'
import { maxMeetingFileSize, type InlineFile } from '#shared/inline-attachments'

const props = defineProps<{ files: InlineFile[], editable?: boolean, compact?: boolean, readTranscript?: boolean, disabled?: boolean }>()
const emit = defineEmits<{ 'update:files': [value: InlineFile[]], uploading: [value: boolean], transcript: [id: string] }>()
const input = useTemplateRef<HTMLInputElement>('input')
const { busy, error, run } = useOpsMutation({ showPendingToast: false, onBusyChange: value => emit('uploading', value) })
const drag = ref(false)

function remove(id: string) {
  error.value = ''
  emit('update:files', props.files.filter(file => file.id !== id))
}

function select() {
  const field = input.value
  if (!field) return
  const files = Array.from(field.files ?? [])
  field.value = ''
  void upload(files)
}

async function upload(files: File[]) {
  drag.value = false
  if (!files.length || busy.value || props.disabled || !props.editable) return
  if (props.files.length + files.length > 500) {
    error.value = 'Un meeting peut contenir jusqu’à 500 pièces jointes.'
    return
  }
  await run(async () => {
    const failures: string[] = []
    const attached = [...props.files]
    for (const file of files) {
      try {
        if (!file.size || file.size > maxMeetingFileSize) {
          failures.push(file.name + (file.size ? ` · Limite de ${maxMeetingFileSize / 1024 ** 2} Mio dépassée` : ' · Fichier vide'))
          continue
        }
        const body = new FormData()
        body.append('file', file)
        const result = await $fetch<InlineFile>('/api/v1/meetings/attachments', { method: 'POST', body })
        attached.push(result)
        emit('update:files', [...attached])
      } catch (reason) {
        failures.push(file.name + ' · ' + errorText(reason))
      }
    }
    error.value = failures.join('\n')
  })
}
</script>

<template>
  <div class="space-y-2">
    <OpsListTransition tag="ul" aria-label="Pièces jointes du meeting" class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-2">
      <li v-for="file in files" :key="file.id" class="min-w-0">
        <div class="flex items-center gap-1 rounded-lg border border-default px-2 py-1.5">
          <a :href="file.url" download class="flex flex-1 items-center gap-2 min-w-0 p-1 text-primary hover:underline" :title="file.name">
            <UIcon name="i-lucide-download" class="size-4 shrink-0" />
            <span class="truncate text-sm">{{ file.name }}</span>
          </a>
          <UButton v-if="readTranscript && transcriptCandidate(file)" icon="i-lucide-text-search" size="xs" color="neutral" variant="ghost"
            :aria-label="'Lire comme transcription · ' + file.name" title="Lire comme transcription" @click="emit('transcript',file.id)" />
          <UButton v-if="editable" :disabled="disabled || busy" :aria-label="'Retirer ' + file.name"
            icon="i-lucide-x" size="xs" color="neutral" variant="ghost" @click="remove(file.id)" />
        </div>
      </li>
    </OpsListTransition>
    <div v-if="editable">
      <input ref="input" type="file" aria-label="Pièces jointes" multiple hidden :disabled="disabled || busy" @change="select">
      <UButton :label="compact ? 'Joindre' : `Joindre des fichiers · ${maxMeetingFileSize / 1024 ** 2} Mio par fichier`" type="button" color="neutral" variant="outline" icon="i-lucide-paperclip"
        class="justify-center" :class="[compact ? '' : 'w-full border border-dashed py-3 ring-0', drag ? 'border-primary bg-primary/10' : 'border-accented']"
        :loading="busy" :disabled="disabled || busy" @click="input?.click()"
        @dragover.prevent="drag = true" @dragleave.prevent="drag = false" @drop.prevent="upload(Array.from($event.dataTransfer?.files ?? []))" />
      <p v-if="error" role="alert" class="mt-1 whitespace-pre-line text-xs text-error">{{ error }}</p>
    </div>
  </div>
</template>
