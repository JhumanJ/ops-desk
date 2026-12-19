import { meetingInput } from '../../../../shared/meetings'
import { saveMeeting } from '../../../domain/meetings'
import { requireActor } from '../../../utils/auth'
import { body } from '../../../utils/request'

export default defineEventHandler(async event => {
  const actor = await requireActor(event,'write')
  const result = await saveMeeting(actor,await body(event,meetingInput))
  setResponseStatus(event,201)
  return result
})
