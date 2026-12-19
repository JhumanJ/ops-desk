import { describe, expect, it } from 'vitest'
import { activeCueTime, cueTime, matchingRecording, transcriptCandidate, transcriptFile, transcriptTimeline } from '../app/utils/transcript-playback'

describe('sources de transcription', () => {
  it('ouvre les sous-titres et les transcriptions identifiées, propose les autres textes à la demande', () => {
    for (const name of ['Appel.SRT', 'visio.vtt', 'Transcription du 2.txt', 'transcripts.json']) {
      expect(transcriptFile({ name })).toBe(true)
    }
    for (const name of ['résumé.txt', 'export.json']) {
      expect(transcriptCandidate({ name })).toBe(true)
      expect(transcriptFile({ name })).toBe(false)
    }
    for (const name of ['metadata.json', 'transcription-metadata.json', 'notes.vtt.exe', 'appel.mp4']) {
      expect(transcriptCandidate({ name })).toBe(false)
    }
    expect(matchingRecording('RDV.VTT', 'rdv.mp4')).toBe(true)
    expect(matchingRecording('Démo-transcription.txt', 'De\u0301mo.opus')).toBe(true)
    expect(matchingRecording('session 2.vtt', 'session 1.m4a')).toBe(false)
  })
})

describe('repères de lecture', () => {
  it('ne démarre pas la synchronisation sans durée, sans repères ou en cas de chronologies incompatibles', () => {
    expect(transcriptTimeline([{ text: 'Bonjour.' }], 100)).toEqual({})
    const cues = [{ start: 0, text: 'Bonjour.' }, { start: 60, text: 'Merci.' }]
    expect(transcriptTimeline(cues, NaN)).toEqual({})
    expect(transcriptTimeline(cues, 20).warning).toContain('durée')
    expect(transcriptTimeline([...cues, cues[0]!], 100).warning).toContain('ordre')
    expect(transcriptTimeline([{ start: 0, end: 100, text: 'Salut.' }], 3).entries).toBeUndefined()
  })

  it('suit les sauts avant et arrière, les fins explicites et les silences sans réordonner la discussion', () => {
    const cues = [
      { start: 1.5, end: 3.3, text: 'Bonjour.' },
      { start: 8, text: 'Reprise.' },
      { start: 7, text: 'Question.' },
      { start: 8, text: 'En même temps.' },
    ]
    const { entries } = transcriptTimeline(cues, 10)
    expect(entries?.map(x => x.start)).toEqual([1.5, 7, 8, 8])
    expect(cues[1]?.start).toBe(8)
    expect(activeCueTime(entries!, 8.2)).toBe(8)
    expect(activeCueTime(entries!, 7)).toBe(7)
    expect(activeCueTime(entries!, 3.3)).toBeUndefined()
    expect(activeCueTime(entries!, 1.5)).toBe(1.5)
    expect(activeCueTime(entries!, 0)).toBeUndefined()
    const overlap = [{ start: 0, end: 6, text: 'Question.' }, { start: 2, end: 3, text: 'Oui.' }]
    expect(activeCueTime(overlap, 2.5)).toBe(2)
    expect(activeCueTime(overlap, 4)).toBe(0)
    expect(activeCueTime(overlap, 6)).toBeUndefined()
    expect(cueTime(0)).toBe('00:00')
    expect(cueTime(3799.98)).toBe('01:03:19')
  })
})
