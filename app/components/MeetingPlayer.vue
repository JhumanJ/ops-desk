<script setup lang="ts">
import type { InlineFile } from '#shared/inline-attachments'
import type { RecordingKind } from '~/utils/meeting-media'

defineProps<{ file: InlineFile, kind: RecordingKind }>()
const emit = defineEmits<{ media: [element: HTMLMediaElement | null] }>()
const media = useTemplateRef<HTMLMediaElement>('media')
const failed = ref(false)

onMounted(() => {
  // A server-rendered recording may already have failed before hydration.
  failed.value = Boolean(media.value?.error)
  emit('media', media.value)
})

onBeforeUnmount(() => {
  media.value?.pause()
  emit('media', null)
})
</script>

<template>
  <div>
    <video v-if="kind === 'video'" ref="media" controls playsinline preload="metadata"
      :src="file.url + '?mode=media'" :aria-label="file.name" class="block aspect-video w-full rounded-md bg-black object-contain"
      @error="failed = true" @loadedmetadata="failed = false" />
    <audio v-else ref="media" controls preload="metadata"
      :src="file.url + '?mode=media'" :aria-label="file.name" class="block w-full"
      @error="failed = true" @loadedmetadata="failed = false" />
    <p v-if="failed" role="alert" class="mt-2 text-xs text-error">
      Lecture impossible dans ce navigateur. Vous pouvez télécharger le fichier.
    </p>
  </div>
</template>
