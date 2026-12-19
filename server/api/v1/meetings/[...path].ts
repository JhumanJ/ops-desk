import { z } from 'zod'
import { commentInput, commentPatch, meetingPatchInput, versionInput } from '../../../../shared/meetings'
import { saveMeeting, readMeeting, deleteMeeting } from '../../../domain/meetings'
import { changeComment, comments } from '../../../domain/meeting-comments'
import { history } from '../../../domain/records'
import { requireActor } from '../../../utils/auth'
import { parse, body, failure } from '../../../utils/request'

export default defineEventHandler(async event => {
  const method = event.method
  const actor = await requireActor(event,method === 'GET' ? 'read' : 'write')
  const parts = getRouterParam(event,'path')?.split('/') ?? []
  const id = parse(z.uuid(),parts[0])
  if (parts.length === 1) {
    if (method === 'GET') return readMeeting(id)
    if (method === 'PATCH') return saveMeeting(actor,await body(event,meetingPatchInput),id)
    if (method === 'DELETE') return deleteMeeting(actor,id,(await body(event,versionInput)).version)
  }
  if (parts.length === 2 && parts[1] === 'activity' && method === 'GET') return history('meetings',id)
  if (parts[1] === 'comments') {
    if (parts.length === 2) {
      if (method === 'GET') return comments(id)
      if (method === 'POST') {
        const result = await changeComment(actor,id,await body(event,commentInput))
        setResponseStatus(event,201)
        return result
      }
    }
    if (parts.length === 3) {
      const commentId = parse(z.uuid(),parts[2])
      if (method === 'PATCH') return changeComment(actor,id,await body(event,commentPatch),commentId)
      if (method === 'DELETE') return changeComment(actor,id,await body(event,versionInput),commentId)
    }
  }
  failure(405, 'Opération indisponible.')
})
