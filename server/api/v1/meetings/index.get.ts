import { meetingQuery } from '../../../../shared/meetings'
import { listMeetings } from '../../../domain/meetings'
import { requireActor } from '../../../utils/auth'
import { parse } from '../../../utils/request'

export default defineEventHandler(async event => {
  await requireActor(event)
  return listMeetings(parse(meetingQuery,getQuery(event)))
})
