import { describe, expect, it } from 'vitest'
import { maxTranscriptCues, parseTranscript } from '../app/utils/meeting-transcript'

describe('transcript reader', () => {
  it('keeps the preamble and timestamped turns, including resets and duplicate timestamps', () => {
    const raw = 'Test transcript\nDate: 01/15/2026\n\n[01:12:30] [Lee] Hello.\nMore.\n[72:30] [Mark] Hi.\n[00:02] End.'
    expect(parseTranscript(raw)).toEqual([
      { text: 'Test transcript\nDate: 01/15/2026' },
      { start: 4350, speaker: 'Lee', text: 'Hello.\nMore.' },
      { start: 4350, speaker: 'Mark', text: 'Hi.' },
      { start: 2, text: 'End.' },
    ])
  })

  it('recognizes milliseconds, headings and multiline excerpts', () => {
    expect(parseTranscript([
      '[00:00:02.340]', 'First excerpt.', '',
      '**[00:05] Alice**', 'Second excerpt.', '',
      '**Leo Martin** `00:07`', 'Third excerpt.', '',
      '[00:10] **Eliza :** Hello!',
      '[00:11] [Leo Martin · at 0 s] Hi!',
      '[00:13.050] Eliza Martin', 'Hello everyone.',
    ].join('\n'))).toEqual([
      { start: 2.34, text: 'First excerpt.' },
      { start: 5, speaker: 'Alice', text: 'Second excerpt.' },
      { start: 7, speaker: 'Leo Martin', text: 'Third excerpt.' },
      { start: 10, speaker: 'Eliza', text: 'Hello!' },
      { start: 11, speaker: 'Leo Martin', text: 'Hi!' },
      { start: 13.05, speaker: 'Eliza Martin', text: 'Hello everyone.' },
    ])
  })

  it('parses TXT sequences, minute ranges and dashes', () => {
    expect(parseTranscript('00:03 Intro\n00:15 Start of test\n[00:27–00:31] Speaker A\nHello\n00:43 — More\n00:50–01:00 — End')).toEqual([
      { start: 3, text: 'Intro' }, { start: 15, text: 'Start of test' },
      { start: 27, end: 31, speaker: 'Speaker A', text: 'Hello' },
      { start: 43, text: 'More' }, { start: 50, end: 60, text: 'End' },
    ])
  })

  it('separates speakers without inventing timestamps', () => {
    expect(parseTranscript('Speaker A: Hello\nSpeaker B : Good evening\nLee Turner: My take\nMark White : Thanks\n[Eliza] Perfect')).toEqual([
      { speaker: 'Speaker A', text: 'Hello' }, { speaker: 'Speaker B', text: 'Good evening' },
      { speaker: 'Lee Turner', text: 'My take' }, { speaker: 'Mark White', text: 'Thanks' },
      { speaker: 'Eliza', text: 'Perfect' },
    ])
  })

  it('keeps wall-clock times, dates and invalid cues out of playback', () => {
    expect(parseTranscript('Local times in Europe/Paris.\n\n[14:11:33 – 14:11:45] Speaker A: Hello')).toEqual([
      { text: 'Local times in Europe/Paris.' }, { speaker: 'Speaker A', text: '[14:11:33 – 14:11:45] Hello' },
    ])
    const raw = 'Date: the 24th\nTomorrow at 10:30.\n14:30 Departure\n16:00 Arrival\n[00:78] Out of range\n[190:00:00] Too long'
    expect(parseTranscript(raw).every(cue => cue.start === undefined && !cue.speaker)).toBe(true)
    expect(parseTranscript(raw).map(cue => cue.text).join('\n')).toBe(raw)
  })

  it('distinguishes English metadata and chapter headings from speakers and playback cues', () => {
    const raw = 'Title: Planning\n\n00:01 — Chapter 1\n\n[00:03] Participant 1: Welcome.\n[00:07] Sam van Dijk: Hello.'
    expect(parseTranscript(raw)).toEqual([
      { text: 'Title: Planning' }, { text: '00:01 — Chapter 1' },
      { speaker: 'Participant 1', start: 3, text: 'Welcome.' },
      { speaker: 'Sam van Dijk', start: 7, text: 'Hello.' },
    ])
    const cue = '[14:11:33] Speaker A: Hello'
    expect(parseTranscript('Local timestamps\n\n' + cue).at(-1)?.start).toBeUndefined()
    expect(parseTranscript('Relative timestamps\n\n' + cue).at(-1)?.start).toBe(51093)
  })

  it('reads numbered SRT with explicit end times and multiline text', () => {
    expect(parseTranscript('\uFEFF1\r\n00:00:00,500 --> 00:00:03,010\r\nHello\r\neveryone.\r\n\r\n2\r\n00:00:04,000 --> 00:00:07,001\r\nThanks')).toEqual([
      { start: 0.5, end: 3.01, text: 'Hello\neveryone.' }, { start: 4, end: 7.001, text: 'Thanks' },
    ])
  })

  it('reads WebVTT identifiers, voices and positions without interpreting HTML', () => {
    expect(parseTranscript([
      'WEBVTT', '', 'turn-1', '00:00.010 --> 00:03.200 align:start position:10%',
      '<v Lee>Hello</v>', '', 'turn-2', '00:05.000 --> 00:06.000', '<v.test Tom>Thanks <script>test</script></v>',
    ].join('\n'))).toEqual([
      { speaker: 'Lee', start: 0.01, end: 3.2, text: 'Hello' },
      { speaker: 'Tom', start: 5, end: 6, text: 'Thanks <script>test</script>' },
    ])
  })

  it('preserves free text even if parsing would exceed the segment limit', () => {
    expect(parseTranscript('  \r\n')).toEqual([])
    expect(parseTranscript('One free-form\nparagraph.')).toEqual([{ text: 'One free-form\nparagraph.' }])
    const raw = '[00:03] Hello\n'.repeat(maxTranscriptCues + 1)
    expect(parseTranscript(raw)).toEqual([{ text: raw }])
  })
})
