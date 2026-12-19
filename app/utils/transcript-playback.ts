import type { InlineFile } from '../../shared/inline-attachments'
import type { TranscriptCue } from './meeting-transcript'

export function transcriptCandidate(file: Pick<InlineFile, 'name'>) {
  return /\.(?:vtt|srt|txt|json)$/i.test(file.name) && !/meta[ _-]?data.*\.json$/i.test(file.name)
}

// Text and JSON attachments can be unrelated. Only open a clear match automatically.
export function transcriptFile(file: Pick<InlineFile, 'name'>) {
  return transcriptCandidate(file) && (/\.(?:vtt|srt)$/i.test(file.name) || /transcri(?:pt|be)|sous[ _-]?titres?/i.test(file.name))
}

export function matchingRecording(transcript: string, recording: string) {
  const stem = (name: string) => name.normalize('NFC').toLowerCase().replace(/\.[^.]+$/, '')
  const title = stem(transcript)
  return title === stem(recording) || title.replace(/[ ._-]+transcript(?:s|ion)?$/, '') === stem(recording)
}

export function cueTime(seconds: number) {
  const pad = (part: number) => String(Math.floor(part)).padStart(2, '0')
  const h = Math.floor(seconds / 3600)
  return (h ? pad(h) + ':' : '') + pad(seconds / 60 % 60) + ':' + pad(seconds % 60)
}

// The displayed order stays faithful to the source even for small overlaps.
// A restart partway through the text usually means several recordings were concatenated.
export function transcriptTimeline(cues: TranscriptCue[], duration: number) {
  const timed = cues.filter((cue): cue is TranscriptCue & { start: number } => cue.start !== undefined)
  if (!timed.length || !Number.isFinite(duration) || duration <= 0) return {}
  let latest = 0
  for (const cue of timed) {
    if (cue.start < latest - 5) return { warning: 'Les repères repartent à zéro ou changent d’ordre. Synchronisation désactivée.' }
    latest = Math.max(latest, cue.start)
    if (cue.start >= duration || (cue.end ?? 0) > duration + 2) {
      return { warning: 'Les repères dépassent la durée de cet enregistrement. Synchronisation désactivée.' }
    }
  }
  return { entries: timed.sort((a, b) => a.start - b.start) }
}

export function activeCueTime(entries: (TranscriptCue & { start: number })[], position: number) {
  let low = 0
  let high = entries.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (entries[mid]!.start <= position) low = mid + 1
    else high = mid
  }
  // A short interjection may end while an earlier subtitle is still playing.
  // Untimed ends, by contrast, are bounded by the next start.
  for (let i = low - 1; i >= 0; i--) {
    const cue = entries[i]!
    const end = cue.end ?? entries[i + 1]?.start ?? Infinity
    if (position < end) return cue.start
  }
}
