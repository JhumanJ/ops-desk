import { expect, it } from 'vitest'
import { mediaContentType } from '../server/utils/media-content-type'
import { mediaRange } from '../server/utils/media-playback'

function box(type: string, data: Buffer) {
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + data.length)
  header.write(type, 4)
  return Buffer.concat([header, data])
}

const opus = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(22), Buffer.from([1, 19]), Buffer.from('OpusHead'), Buffer.alloc(11)])
const mp4 = box('ftyp', Buffer.from('isom0000'))
const audio = box('hdlr', Buffer.from('00000000soun'))
const video = box('hdlr', Buffer.from('00000000vide'))
const webm = Buffer.from('1a45dfa39f4282847765626d', 'hex')

it('detects audio and video from bytes, including common containers shared by both', () => {
  expect(mediaContentType(opus)).toBe('audio/ogg')
  expect(mediaContentType(Buffer.from('RIFF0000WAVEfmt '))).toBe('audio/wav')
  expect(mediaContentType(Buffer.from('49443304000000000002eefffffb906400', 'hex'))).toBe('audio/mpeg')
  expect(mediaContentType(Buffer.from('fff150804580fc0000000000', 'hex'))).toBe('audio/aac')
  expect(mediaContentType(Buffer.from('fLaC00000000'))).toBe('audio/flac')
  expect(mediaContentType(box('ftyp', Buffer.from('M4A 0000')))).toBe('audio/mp4')
  expect(mediaContentType(Buffer.concat([mp4, box('moov', audio)]))).toBe('audio/mp4')
  expect(mediaContentType(Buffer.concat([mp4, box('moov', Buffer.concat([audio, video]))]))).toBe('video/mp4')
  expect(mediaContentType(box('ftyp', Buffer.from('qt  0000')))).toBe('video/quicktime')
  expect(mediaContentType(Buffer.concat([webm, Buffer.from('A_OPUS')]))).toBe('audio/webm')
  expect(mediaContentType(Buffer.concat([webm, Buffer.from('A_OPUS V_VP9')]))).toBe('video/webm')
  for (const data of ['OggS000000000000', 'ID3<script>1</script>', '1111ftypisom0000', '<html>audio.mp3</html>']) {
    expect(mediaContentType(Buffer.from(data))).toBeUndefined()
  }
})


it('accepts a single byte range, rejects invalid and multiple ranges', () => {
  expect(mediaRange('bytes=-3',10)).toEqual({start:7,end:9})
  expect(mediaRange('bytes=4-',10)).toEqual({start:4,end:9})
  expect(mediaRange('bytes=0-18',10)).toEqual({start:0,end:9})
  for (const value of ['bytes=-0','bytes=6-5','bytes=10-','bytes=1-2,4-5','bytes=-','unknown']) {
    expect(mediaRange(value,10)).toBeUndefined()
  }
})
