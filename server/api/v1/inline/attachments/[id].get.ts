import { z } from 'zod'
import { getFile } from '../../../../domain/meeting-files'
import { requireActor } from '../../../../utils/auth'
import { parse } from '../../../../utils/request'
import { disposition, playMedia } from '../../../../utils/media-playback'

export default defineEventHandler(async event => {
  const actor = await requireActor(event)
  const { mode } = parse(z.strictObject({ mode: z.enum(['metadata','media']).optional() }), getQuery(event))
  const id = parse(z.uuid(), getRouterParam(event,'id'))
  const row = await getFile(actor, id, !!mode)
  if (mode === 'metadata') return row
  if (mode === 'media') return playMedia(event, row, async range => (await getFile(actor,id,false,range)).bytes)
  setResponseHeaders(event, {
    'content-type': 'application/octet-stream', 'content-length': row.size_bytes,
    'content-disposition': disposition(row.name), 'content-security-policy': "default-src 'none'; sandbox",
  })
  return row.bytes as Buffer
})
