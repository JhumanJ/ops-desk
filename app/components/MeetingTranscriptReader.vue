<script setup lang="ts">
import { parseTranscript } from '~/utils/meeting-transcript'
import { parseTranscriptJson } from '~/utils/meeting-transcript-json'
import { cueTime } from '~/utils/transcript-playback'

const props = defineProps<{ raw: string, media: HTMLMediaElement | null, json?: boolean }>()
const original = ref(false)
const follow = ref(true)
const search = ref('')
const list = useTemplateRef<HTMLOListElement>('list')
const cues = computed(() => {
  if (props.json) return parseTranscriptJson(props.raw)
  if (props.raw.trimStart().startsWith('{')) {
    const segments = parseTranscriptJson(props.raw)
    if (segments.length) return segments
  }
  return parseTranscript(props.raw)
})
const { active, timeline, error, playAt } = useTranscriptPlayback(() => props.media, cues)

function simplify(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

const rows = computed(() => cues.value.map((cue, index) => {
  const time = cue.start === undefined ? '' : cueTime(cue.start)
  return {
    ...cue, index, time,
    search: simplify([time, cue.speaker, cue.text].join(' ')),
  }
}))
const query = computed(() => simplify(search.value.trim()))
const visible = computed(() => query.value ? rows.value.filter(row => row.search.includes(query.value)) : rows.value)
const synced = computed(() => Boolean(timeline.value.entries))

function reveal() {
  const container = list.value
  const row = container?.querySelector<HTMLElement>('[aria-current="time"]')
  if (!container || !row || !follow.value || query.value) return
  const top = row.offsetTop - container.scrollTop
  if (top < 0 || top + row.offsetHeight > container.clientHeight) {
    container.scrollTop = row.offsetTop - Math.max(0, (container.clientHeight - row.offsetHeight) / 2)
  }
}

watch([active, follow, list, query], reveal, { flush: 'post' })
watch(query, () => { if (list.value) list.value.scrollTop = 0 })
function stopFollowing() {
  if (synced.value && !query.value && list.value && list.value.scrollHeight > list.value.clientHeight) follow.value = false
}

function jump(seconds: number) {
  search.value = ''
  follow.value = true
  void playAt(seconds)
}
</script>

<template>
  <div class="space-y-3">
    <div v-if="rows.length" class="flex flex-wrap items-center gap-2">
      <OpsSearchInput v-if="!original" v-model="search" label="Rechercher dans la transcription" placeholder="Rechercher…" clearable width="compact" />
      <span v-if="query && !original" role="status" class="text-xs text-muted">{{ visible.length }} passage{{ visible.length > 1 ? 's' : '' }}</span>
      <div class="ms-auto flex items-center gap-1">
        <UButton v-if="synced && !original && !query" size="xs" icon="i-lucide-audio-lines" label="Suivre la lecture"
          :aria-pressed="follow" :color="follow ? 'primary' : 'neutral'" :variant="follow ? 'soft' : 'outline'" @click="follow = !follow" />
        <UButton size="xs" variant="ghost" color="neutral" :icon="original ? 'i-lucide-align-left' : 'i-lucide-file-text'"
          :label="original ? 'Vue lecture' : 'Texte brut'" @click="original = !original" />
      </div>
    </div>
    <p v-else class="text-sm text-muted">Format de transcription non reconnu. Affichage du fichier original.</p>
    <p v-if="original || !rows.length" class="max-h-[70dvh] overflow-auto whitespace-pre-wrap wrap-anywhere text-sm leading-6">{{ raw }}</p>
    <template v-else>
      <p v-if="timeline.warning || error" role="status" class="flex items-start gap-2 text-xs text-muted">
        <UIcon name="i-lucide-info" class="size-4 shrink-0" />{{ timeline.warning || error }}
      </p>
      <ol ref="list" aria-label="Passages de la transcription" tabindex="0"
        class="relative max-h-[65dvh] space-y-1 overflow-y-auto rounded-lg focus-visible:outline-primary"
        @wheel.passive="stopFollowing" @touchmove.passive="stopFollowing" @keydown.page-down="stopFollowing" @keydown.page-up="stopFollowing">
        <li v-for="row in visible" :key="row.index" v-memo="[row, synced, row.start === active]"
          :aria-current="row.start !== undefined && row.start === active ? 'time' : undefined"
          class="flex items-start gap-2 rounded-lg px-2 py-2.5 text-sm leading-6 aria-[current=time]:bg-primary/8 aria-[current=time]:shadow-[inset_3px_0_var(--ui-primary)] sm:gap-3 sm:px-3">
          <div v-if="row.time" class="shrink-0 font-mono text-xs leading-6 tabular-nums">
            <button v-if="synced && row.start !== undefined" type="button" class="cursor-pointer rounded-md bg-primary/8 px-1.5 font-medium text-primary hover:bg-primary/15 focus-visible:outline-primary"
              :aria-label="'Lire à ' + row.time" :title="'Lire à ' + row.time" @click="jump(row.start)">{{ row.time }}</button>
            <span v-else class="text-muted">{{ row.time }}</span>
          </div>
          <div class="min-w-0 flex-1 wrap-anywhere">
            <div v-if="row.speaker" class="mb-1 flex items-center gap-2 text-[13px] font-semibold text-highlighted">
              <UAvatar :alt="row.speaker" size="3xs" />
              {{ row.speaker }}
            </div>
            <p class="whitespace-pre-wrap">{{ row.text }}</p>
          </div>
        </li>
      </ol>
      <OpsState v-if="!visible.length" empty="Aucun passage trouvé." empty-variant="column" />
    </template>
  </div>
</template>
