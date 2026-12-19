import { z } from 'zod'
import { resources } from '../../../shared/records'
import { list, detail, history, save, promote } from '../../domain/records'
import { requireActor } from '../../utils/auth'
import { failure, parse } from '../../utils/request'

export default defineEventHandler(async event => {
  const read = event.method === 'GET'
  const actor = await requireActor(event, read ? 'read' : 'write')
  const parts = getRouterParam(event, 'path')?.split('/') ?? []
  const resource = z.enum(resources).safeParse(parts[0])
  if (parts.length === 3 && parts[0] === 'organizations' && parts[2] === 'client' && event.method === 'POST') {
    return promote(actor, parse(z.uuid(), parts[1]), await readBody(event))
  }
  if (!resource.success || parts.length > 3 || (parts.length === 3 && parts[2] !== 'activity')) {
    failure(404, 'Route inconnue.')
  }
  const kind = resource.data
  if (parts.length === 1) {
    if (read) return list(kind, getQuery(event))
    if (event.method === 'POST') {
      const result = await save(actor, kind, await readBody(event))
      setResponseStatus(event, 201)
      return result
    }
  } else {
    const id = parse(z.uuid(), parts[1])
    if (parts.length === 3) {
      if (read) return history(kind, id)
    } else {
      if (read) return detail(kind, id)
      if (event.method === 'PATCH') return save(actor, kind, await readBody(event), id)
    }
  }
  failure(405, 'Méthode indisponible.')
})
