import { appOrigin } from '../domain/access'
import { failure } from '../utils/request'

export default defineEventHandler(event => {
  setResponseHeaders(event, {
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  })
  if (!event.path.startsWith('/_nuxt/')) setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (!event.path.startsWith('/api/') || ['GET', 'HEAD'].includes(event.method)) return
  const path = getRequestURL(event).pathname
  const upload = path === '/api/v1/meetings/attachments' && event.method === 'POST'
  const meeting = /^\/api\/v1\/meetings(?:\/[a-f0-9-]+)?$/i.test(path)
  const expected = upload ? 'multipart/form-data' : 'application/json'
  if (getHeader(event, 'content-type')?.split(';')[0]?.trim() !== expected) failure(415, 'Type de contenu attendu ' + expected)
  const limit = upload ? 101 * 1024 ** 2 : meeting ? 32 * 1024 ** 2 : 128 * 1024
  const length = Number(getHeader(event, 'content-length'))
  if ((upload || meeting) && !Number.isSafeInteger(length)) failure(411, 'Taille de la requête requise.')
  if (length > limit) failure(413, 'Requête trop grande.')
  const agent = event.path.startsWith('/api/v1/') && getHeader(event, 'authorization')?.startsWith('Bearer ')
  if (!agent && getHeader(event, 'origin') !== appOrigin()) {
    failure(403, 'Origine de la requête refusée.')
  }
})
