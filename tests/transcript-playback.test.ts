import { describe, expect, it } from 'vitest'
import { activeCueTime, cueTime, matchingRecording, transcriptCandidate, transcriptFile, transcriptTimeline } from '../app/utils/transcript-playback'

describe('transcript sources', () => {
  it('opens subtitles and recognized transcripts and offers other text files on demand', () => {
    for (const name of ['Call.SRT', 'video.vtt', 'Transcript 2.txt', 'transcripts.json', 'call-subtitles.txt']) {
      expect(transcriptFile({ name })).toBe(true)
    }
    for (const name of ['summary.txt', 'export.json']) {
      expect(transcriptCandidate({ name })).toBe(true)
      expect(transcriptFile({ name })).toBe(false)
    }
    for (const name of ['metadata.json', 'transcript-metadata.json', 'notes.vtt.exe', 'call.mp4']) {
      expect(transcriptCandidate({ name })).toBe(false)
    }
    expect(matchingRecording('MEETING.VTT', 'meeting.mp4')).toBe(true)
    expect(matchingRecording('Ångstrom-transcript.txt', 'A\u030Angstrom.opus')).toBe(true)
    expect(matchingRecording('session 2.vtt', 'session 1.m4a')).toBe(false)
  })
})

describe('playback cues', () => {
  it('skips synchronization without a duration, without cues or with inconsistent timelines', () => {
    expect(transcriptTimeline([{ text: 'Hello.' }], 100)).toEqual({})
    const cues = [{ start: 0, text: 'Hello.' }, { start: 60, text: 'Thanks.' }]
    expect(transcriptTimeline(cues, NaN)).toEqual({})
    expect(transcriptTimeline(cues, 20).warning).toContain('length')
    expect(transcriptTimeline([...cues, cues[0]!], 100).warning).toContain('order')
    expect(transcriptTimeline([{ start: 0, end: 100, text: 'Hi.' }], 3).entries).toBeUndefined()
  })

  it('handles forward and backward seeks, explicit endings and silence without reordering speakers', () => {
    const cues = [
      { start: 1.5, end: 3.3, text: 'Hello.' },
      { start: 8, text: 'Resuming.' },
      { start: 7, text: 'Question.' },
      { start: 8, text: 'At the same time.' },
    ]
    const { entries } = transcriptTimeline(cues, 10)
    expect(entries?.map(x => x.start)).toEqual([1.5, 7, 8, 8])
    expect(cues[1]?.start).toBe(8)
    expect(activeCueTime(entries!, 8.2)).toBe(8)
    expect(activeCueTime(entries!, 7)).toBe(7)
    expect(activeCueTime(entries!, 3.3)).toBeUndefined()
    expect(activeCueTime(entries!, 1.5)).toBe(1.5)
    expect(activeCueTime(entries!, 0)).toBeUndefined()
    const overlap = [{ start: 0, end: 6, text: 'Question.' }, { start: 2, end: 3, text: 'Yes.' }]
    expect(activeCueTime(overlap, 2.5)).toBe(2)
    expect(activeCueTime(overlap, 4)).toBe(0)
    expect(activeCueTime(overlap, 6)).toBeUndefined()
    expect(cueTime(0)).toBe('00:00')
    expect(cueTime(3799.98)).toBe('01:03:19')
  })
})
