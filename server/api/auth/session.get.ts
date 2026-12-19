import { requireActor } from '../../utils/auth'

export default defineEventHandler(async event => {
  const { id, name, email, is_admin, session_id } = await requireActor(event, 'human')
  return { id, name, email, is_admin, session_id }
})
