import { describe, expect, it } from 'vitest'
import { recordingKind } from '../app/utils/meeting-media'

describe('meeting recordings', () => {
  it('prefers the detected format and recognizes older generic attachments', () => {
    expect(recordingKind({ name: 'call.webm', content_type: 'audio/webm; codecs=opus' })).toBe('audio')
    expect(recordingKind({ name: 'demo', content_type: 'video/mp4' })).toBe('video')
    expect(recordingKind({ name: 'message.OPUS', content_type: 'application/octet-stream' })).toBe('audio')
    expect(recordingKind({ name: 'meeting.m4a', content_type: 'application/octet-stream' })).toBe('audio')
    expect(recordingKind({ name: 'screen.mov', content_type: 'application/octet-stream' })).toBe('video')
    expect(recordingKind({ name: 'image.mp4', content_type: 'image/png' })).toBeUndefined()
    expect(recordingKind({ name: 'call.mp3.txt', content_type: 'application/octet-stream' })).toBeUndefined()
  })
})
