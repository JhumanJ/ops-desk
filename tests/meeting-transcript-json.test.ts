import { describe, expect, it } from 'vitest'
import { parseTranscriptJson } from '../app/utils/meeting-transcript-json'

const json = (...segments: unknown[]) => JSON.stringify({ segments })
const line = { start: 1.5, end: 3, text: 'Hello.' }

describe('meeting transcripts in JSON', () => {
  it('reads exported audio timestamps, including overlaps', () => {
    const raw = json(
      { audio_start_time: 0, audio_end_time: 2.34, display_time: '14:12:30', text: 'Hello.' },
      { audio_start_time: 2.1, audio_end_time: 4.52, text: 'Thanks.' },
    )
    expect(parseTranscriptJson('\uFEFF' + raw)).toEqual([
      { start: 0, end: 2.34, text: 'Hello.' },
      { start: 2.1, end: 4.52, text: 'Thanks.' },
    ])
  })

  it('preserves Whisper times in seconds and explicit speaker names', () => {
    expect(parseTranscriptJson(json(
      { ...line, speaker: '  Ana  ' },
      { start: 1200, end: 1201, text: '  See you soon. ', speaker: { name: 'Max' } },
    ))).toEqual([
      { ...line, speaker: 'Ana' },
      { start: 1200, end: 1201, text: 'See you soon.' },
    ])
  })

  it('rejects metadata and incomplete files without showing a partial transcript', () => {
    for (const raw of [
      '{', 'null', '[]', '{"transcript_file":"transcripts.json"}', '{"segments":{}}',
      json(null), json(line, {}), json({ ...line, text: ' ' }), json({ ...line, start: '1' }),
      json({ ...line, audio_start_time: 1 }), json({ ...line, start: -1 }), json({ ...line, end: 1 }),
      json(line, { ...line, start: 0 }), json({ ...line, end: 604801 }),
      JSON.stringify({ segments: Array(10_001).fill(line) }), ' '.repeat(5_000_000) + json(line),
    ]) expect(parseTranscriptJson(raw)).toEqual([])
  })
})
