import type { TranscriptCue } from '~/utils/meeting-transcript'
import { activeCueTime, transcriptTimeline } from '~/utils/transcript-playback'

export function useTranscriptPlayback(media: () => HTMLMediaElement | null, cues: ComputedRef<TranscriptCue[]>) {
  const position = ref(-1)
  const duration = ref(0)
  const error = ref('')
  const timeline = computed(() => transcriptTimeline(cues.value, duration.value))
  const active = computed(() => {
    const entries = timeline.value.entries
    if (entries) return activeCueTime(entries, position.value)
  })

  watch(media, (element, _, cleanup) => {
    error.value = ''
    function sync() {
      duration.value = element && !element.error ? element.duration : 0
      position.value = element && !element.ended ? element.currentTime : -1
    }
    sync()
    if (!element) return
    const events = ['loadedmetadata', 'durationchange', 'timeupdate', 'seeking', 'seeked', 'ended', 'error']
    for (const event of events) element.addEventListener(event, sync)
    cleanup(() => {
      for (const event of events) element.removeEventListener(event, sync)
    })
  }, { immediate: true })

  async function playAt(seconds: number) {
    const element = media()
    if (!element || !timeline.value.entries) return
    error.value = ''
    try {
      element.currentTime = seconds
      await element.play()
    } catch (reason) {
      if (media() === element && !(reason instanceof DOMException && reason.name === 'AbortError')) {
        error.value = 'Utilisez le bouton de lecture de l’enregistrement pour continuer.'
      }
    }
  }

  return { active, timeline, error, playAt }
}
