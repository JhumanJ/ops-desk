import { meetingOptions } from '../../../domain/meetings'
import { requireActor } from '../../../utils/auth'

export default defineEventHandler(async event => {
  await requireActor(event)
  return meetingOptions()
})
