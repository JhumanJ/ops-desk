import { describe, expect, it } from 'vitest'
import { recordingKind } from '../app/utils/meeting-media'

describe('enregistrements de meetings', () => {
  it('privilégie le format détecté et reconnaît les anciennes pièces génériques', () => {
    expect(recordingKind({ name: 'appel.webm', content_type: 'audio/webm; codecs=opus' })).toBe('audio')
    expect(recordingKind({ name: 'démo', content_type: 'video/mp4' })).toBe('video')
    expect(recordingKind({ name: 'message.OPUS', content_type: 'application/octet-stream' })).toBe('audio')
    expect(recordingKind({ name: 'réunion.m4a', content_type: 'application/octet-stream' })).toBe('audio')
    expect(recordingKind({ name: 'écran.mov', content_type: 'application/octet-stream' })).toBe('video')
    expect(recordingKind({ name: 'image.mp4', content_type: 'image/png' })).toBeUndefined()
    expect(recordingKind({ name: 'appel.mp3.txt', content_type: 'application/octet-stream' })).toBeUndefined()
  })
})
