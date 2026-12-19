export type TranscriptCue = { text: string, speaker?: string, start?: number, end?: number }
export const maxTranscriptCues = 10_000
export const maxTranscriptSeconds = 7 * 24 * 3600

// Some exports count minutes beyond 59 instead of switching to hours.
const time = String.raw`(?:\d{1,3}:[0-5]\d:|\d{1,5}:)[0-5]\d(?:[.,]\d{1,3})?`
const range = `(${time})(?:\\s*[-–—]\\s*(${time}))?`
const bracketed = new RegExp(`^\\[${range}\\]\\s*`)
const separated = new RegExp(`^${range}\\s+[-–—]\\s+`)
const subtitle = new RegExp(`^(${time})\\s+-->\\s+(${time})(?:\\s+\\w+:\\S+)*$`)
const bare = new RegExp(`^(${time})\\s+(?=[^-–—\\s])`)
const boldSpeaker = new RegExp('^\\*\\*([^*]{1,100})\\*\\*\\s+`(' + time + ')`$')
const namePrefix = /^([^:]{1,80}):(?:\s+|$)/
const speakerLabel = /^(?:speaker|participant|spk)[ _-](?:[\p{L}\d_-]+|not identified)$/iu
const metadata = /^(?:date|source|file|duration|title|subject|topic|notes?|transcript(?:ion)?|start|end|time|participants?)\b/i

function seconds(value: string) {
  return value.replace(',', '.').split(':').reduce((n, part) => n * 60 + Number(part), 0)
}

// A lone "14:30 appointment" is not sufficient evidence for a media offset.
function hasBareTimes(lines: string[]) {
  let first: number | undefined
  for (const line of lines) {
    const match = bare.exec(line.trim())
    if (!match) continue
    const start = seconds(match[1]!)
    if (first === undefined) first = start
    else if (start > first) return first < 60
  }
  return false
}

function looksLikeName(value: string) {
  if (!value || value.length > 100 || metadata.test(value)) return false
  const words = value.split(/\s+/)
  return words.length <= 6 && words.every((word, index) =>
    /^(?:\(?\p{Lu}[\p{L}\p{M}'’\d._-]*\)?|-|\d+)$/u.test(word)
    || (index > 0 && index < words.length - 1 && /^\p{Ll}{1,3}$/u.test(word)))
}

function speakerLine(line: string, named: boolean) {
  const voice = /^<v(?:\.[^ >]+)*\s+([^>]{1,100})>\s*/i.exec(line)
  const bracket = /^\[([^\]]{1,100})\]\s+/.exec(line)
  const bold = /^\*\*([^*:]{1,100}?)\s*:\*\*\s*/.exec(line)
  const match = voice ?? bracket ?? bold ?? namePrefix.exec(line)
  if (!match) return
  const speaker = match[1]!.trim().replace(/ · at \d+ s$/, '')
  const track = bracket && /^(?:\p{Lu}[\p{L}\d'’_-]*|[\w-]+\.\w{2,5}|\p{L}* ?@)$/u.test(speaker)
  if (voice || track || speakerLabel.test(speaker) || ((named || bold || bracket) && looksLikeName(speaker))) {
    return { speaker, text: line.slice(match[0].length) }
  }
}

// Timestamps are offsets from the original recording. Never rebase cropped
// transcripts or turn explicit wall-clock times into playable positions.
export function parseTranscript(raw: string): TranscriptCue[] {
  const lines = raw.split(/\r\n?|\n/, 50_001)
  if (lines.length > 50_000) return [{ text: raw }]
  const header = raw.slice(0, 1000)
  const wallClock = /\b(?:Europe\/Paris|(?:local|absolute|wall[- ]clock) time(?:s|stamps?)?|time zone)\b/i.test(header) && !/\brelative\b/i.test(header)
  const allowBare = hasBareTimes(lines)
  const names = lines.filter(line => looksLikeName(namePrefix.exec(line)?.[1]?.trim() ?? '')).length >= 2
  const cues: TranscriptCue[] = []
  let current: TranscriptCue | undefined
  let webvtt = false

  for (let i = 0; i < lines.length; i++) {
    if (cues.length > maxTranscriptCues) return [{ text: raw }]
    const line = lines[i]!.trim()
    if (!line) {
      if (current?.text) current = undefined
      continue
    }
    if (/^WEBVTT(?:\s|$)/.test(line)) {
      webvtt = true
      continue
    }
    // SRT sequence numbers and WebVTT identifiers precede the timing line.
    if (!current && (webvtt || /^\d+$/.test(line)) && subtitle.test(lines[i + 1]?.trim() ?? '')) continue

    const sub = subtitle.exec(line)
    const bold = boldSpeaker.exec(line)
    const heading = line.startsWith('**[') && line.endsWith('**')
    const content = heading ? line.slice(2, -2) : line
    // Chapter headers may use HH:MM while the actual turns use HH:MM:SS.
    const chapter = /^\d\d:\d\d [—–] (?:part|chapter|sequence|segment|block|section|excerpt|track) \d+$/i.test(line)
    const mark = chapter ? null : sub ?? bracketed.exec(content) ?? separated.exec(content) ?? (allowBare ? bare.exec(content) : null)
    if (mark || bold) {
      const clock = mark?.[1] ?? bold![2]!
      const start = seconds(clock)
      const end = mark?.[2] ? seconds(mark[2]) : undefined
      const body = mark ? content.slice(mark[0].length).trim() : ''
      const standaloneName = body.includes(' ') && !body.includes('.') && looksLikeName(body) && /^\p{L}/u.test(lines[i + 1]?.trim() ?? '')
      const speaker = bold?.[1] ?? (heading || speakerLabel.test(body) || standaloneName ? body : undefined)
      const cue: TranscriptCue = speaker ? { speaker, text: '' } : speakerLine(body, true) ?? { text: body }
      if ((!sub && wallClock && /^\d+:\d+:/.test(clock)) || start >= maxTranscriptSeconds
        || (end !== undefined && (end > maxTranscriptSeconds || end < start || (sub && end === start)))) {
        cue.text = ((mark?.[0].trim() ?? clock) + ' ' + cue.text).trim()
      } else {
        cue.start = start
        if (end !== undefined && end > start) cue.end = end
      }
      current = cue
      cues.push(current)
      continue
    }

    const value = webvtt ? line.replace(/<\/v>$/i, '').replace(/&#(\d{1,7});/g, (entity, code) =>
      Number(code) <= 0x10ffff ? String.fromCodePoint(Number(code)) : entity) : line
    const voice = speakerLine(value, names || current?.start !== undefined)
    if (voice && current && !current.text && !current.speaker) Object.assign(current, voice)
    else if (voice || !current) {
      current = voice ?? { text: value }
      cues.push(current)
    } else current.text += (current.text ? '\n' : '') + value
  }
  return cues.length > maxTranscriptCues || (!cues.length && raw.trim()) ? [{ text: raw }] : cues
}
