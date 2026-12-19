import type { InlineFile } from '../../shared/inline-attachments'

export type RecordingKind = 'audio' | 'video'
export type MeetingRecording = { file: InlineFile, element: HTMLMediaElement }

function kindFromName(name: string): RecordingKind | undefined {
  if (/\.(mp4|m4v|webm|mov|ogv)$/i.test(name)) return 'video'
  if (/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba)$/i.test(name)) return 'audio'
}

export function recordingKind(file: Pick<InlineFile, 'content_type' | 'name'>): RecordingKind | undefined {
  const type = file.content_type.toLowerCase().split(';')[0]?.trim()
  if (type?.startsWith('audio/')) return 'audio'
  if (type?.startsWith('video/')) return 'video'
  // Older uploads were stored without a media type. The stream still checks the bytes.
  if (!type || type === 'application/octet-stream') return kindFromName(file.name)
}
