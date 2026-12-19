import { requireActor } from '../../../utils/auth'
import { createError, defineEventHandler, getRequestHeader, sendNoContent, setResponseHeaders } from 'h3'

export default defineEventHandler(async (event) => {
  await requireActor(event)
  const archive = await useStorage('assets:agent-skill').getItemRaw<Uint8Array>('ops-desk.zip')
  if (!archive) throw createError({ statusCode: 404, statusMessage: 'Archive indisponible' })

  const config = useRuntimeConfig(event)
  const etag = `"${config.agentSkillVersion}"`
  setResponseHeaders(event, { ETag: etag })
  const validators = getRequestHeader(event, 'if-none-match')?.split(',').map(value => value.trim().replace(/^W\//, ''))
  if (validators?.some(value => value === etag || value === '*')) return sendNoContent(event, 304)

  setResponseHeaders(event, {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${config.public.agentSkillArchiveName}"`
  })
  return Buffer.from(archive)
})
