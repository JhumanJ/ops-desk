// Inline playback must never inherit an upload's declared MIME type or its extension.
// Check the container first, then distinguish audio-only variants where possible.
function mp4Type(bytes: Buffer) {
  const size = bytes.readUInt32BE(0)
  if (size < 16 || size > bytes.length) return
  const brand = bytes.toString('latin1', 8, 12)
  if (brand === 'qt  ') return 'video/quicktime'
  if (brand === 'M4A ' || brand === 'M4B ') return 'audio/mp4'
  if (!/^(?:iso[m2-9]|mp4[12]|avc1|M4V |dash|MSNV)$/.test(brand)) return

  // Some recorders write the same "isom" brand for voice notes and video.
  // Skip the payload (mdat) and look for the track handlers in the movie box.
  for (let offset = size; offset + 8 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset)
    if (length < 8 || offset + length > bytes.length) break
    if (bytes.toString('latin1', offset + 4, offset + 8) === 'moov') {
      const movie = bytes.subarray(offset, offset + length)
      let audio = false
      for (let pos = movie.indexOf('hdlr'); pos !== -1; pos = movie.indexOf('hdlr', pos + 4)) {
        const handler = movie.toString('latin1', pos + 12, pos + 16)
        if (handler === 'vide') return 'video/mp4'
        if (handler === 'soun') audio = true
      }
      if (audio) return 'audio/mp4'
      break
    }
    offset += length
  }
  return 'video/mp4'
}

function mpegType(bytes: Buffer) {
  let start = 0
  if (bytes.toString('latin1', 0, 3) === 'ID3') {
    if (bytes.length < 10 || bytes.subarray(6, 10).some(byte => byte >= 128)) return
    start = 10 + bytes.subarray(6, 10).reduce((size, byte) => size * 128 + byte, 0)
    if (bytes[3] === 4 && (bytes[5]! & 0x10)) start += 10
  }
  if (start + 4 > bytes.length) return
  const sync = bytes.readUInt16BE(start)
  const flags = bytes[start + 2]!
  if ((sync & 0xfff6) === 0xfff0 && ((flags >> 2) & 15) < 13) return 'audio/aac'
  if ((sync & 0xffe6) === 0xffe2 && (sync & 0x18) !== 8 && (flags >> 4) !== 15 && (flags & 12) !== 12) {
    return 'audio/mpeg'
  }
}

export function mediaContentType(bytes: Buffer) {
  if (bytes.length < 12) return
  const magic = bytes.toString('latin1', 0, 4)
  if (magic === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WAVE') return 'audio/wav'
  if (magic === 'fLaC') return 'audio/flac'
  if (magic === 'OggS' && bytes[4] === 0 && bytes.length > 27) {
    const start = 27 + bytes[26]!
    const packet = bytes.toString('latin1', start, start + 8)
    if (packet === 'OpusHead' || packet.startsWith('\x01vorbis')) return 'audio/ogg'
    if (packet.startsWith('\x80theora')) return 'video/ogg'
    return
  }
  if (bytes.toString('latin1', 4, 8) === 'ftyp') return mp4Type(bytes)
  if (bytes.readUInt32BE(0) === 0x1a45dfa3 && bytes.subarray(0, 128).includes(Buffer.from('4282847765626d', 'hex'))) {
    const tracks = bytes.subarray(0, 65536)
    if (tracks.includes('V_VP8') || tracks.includes('V_VP9') || tracks.includes('V_AV1')) return 'video/webm'
    if (tracks.includes('A_OPUS') || tracks.includes('A_VORBIS')) return 'audio/webm'
  }
  return mpegType(bytes)
}
