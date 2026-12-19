import { getRequestHeader, setResponseHeaders, setResponseStatus, type H3Event } from 'h3'
import { failure } from './request'
import type { InlineFile } from '../../shared/inline-attachments'

export function disposition(name: string) {
  return `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`
}

export function mediaRange(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim())
  if (!match || (!match[1] && !match[2])) return
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  if (start > end) return
  return { start, end }
}

export async function playMedia(event: H3Event, row: InlineFile,
  read: (range?: { start: number, end: number }) => Promise<Buffer>) {
  // The upload route derives this immutable type from the bytes, never from a client header.
  if (!/^(audio|video)\/[a-z0-9-]+$/.test(row.content_type)) failure(415, 'Unrecognized audio or video format.')
  // Without an HTTP validator, an If-Range request must get the entire file.
  const header = getRequestHeader(event, 'if-range') ? undefined : getRequestHeader(event, 'range')
  const range = header === undefined ? undefined : mediaRange(header, row.size_bytes)
  setResponseHeaders(event, { 'accept-ranges': 'bytes' })
  if (header !== undefined && !range) {
    setResponseStatus(event, 416)
    setResponseHeaders(event, { 'content-range': `bytes */${row.size_bytes}`, 'content-length': 0 })
    return Buffer.alloc(0)
  }

  const body = await read(range)
  if (range) {
    setResponseStatus(event, 206)
    setResponseHeaders(event, { 'content-range': `bytes ${range.start}-${range.end}/${row.size_bytes}` })
  }
  setResponseHeaders(event, {
    'content-type': row.content_type,
    'content-disposition': disposition(row.name).replace(/^attachment/, 'inline'),
    'content-length': body.length,
  })
  return body
}
