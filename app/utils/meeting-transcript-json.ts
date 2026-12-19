import { meetingTranscriptMaxLength } from '../../shared/meetings'
import { maxTranscriptCues, maxTranscriptSeconds, type TranscriptCue } from './meeting-transcript'

// Both the archived exports and Whisper's verbose JSON express offsets in seconds.
export function parseTranscriptJson(raw: string): TranscriptCue[] {
  if (raw.length > meetingTranscriptMaxLength) return []
  let data: unknown
  try {
    data = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    return []
  }
  if (!data || typeof data !== 'object' || !('segments' in data)
    || !Array.isArray(data.segments) || data.segments.length > maxTranscriptCues) return []

  const cues: TranscriptCue[] = []
  for (const segment of data.segments) {
    if (!segment || typeof segment !== 'object' || typeof segment.text !== 'string') return []
    const archived = 'audio_start_time' in segment || 'audio_end_time' in segment
    const start = archived ? segment.audio_start_time : segment.start
    const end = archived ? segment.audio_end_time : segment.end
    const text = segment.text.trim()
    // Consecutive speakers can overlap. Keep the original order, including ties.
    if (!text || !Number.isFinite(start) || !Number.isFinite(end)
      || start < (cues.at(-1)?.start ?? 0) || end <= start || end > maxTranscriptSeconds) return []

    const cue: TranscriptCue = { start, end, text }
    const speaker = typeof segment.speaker === 'string' ? segment.speaker.trim() : ''
    if (speaker && speaker.length <= 200 && !/[\r\n]/.test(speaker)) cue.speaker = speaker
    cues.push(cue)
  }
  return cues
}
