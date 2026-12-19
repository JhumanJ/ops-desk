import { requireActor } from '../../utils/auth'

export default defineEventHandler(async event => {
  const actor = await requireActor(event)
  return {
    member: { id: actor.id, name: actor.name },
    agent: actor.agent_id ? { id: actor.agent_id, name: actor.agent_name } : null,
    scopes: actor.can_write ? ['read','write'] : ['read'],
    expires_at: actor.expires_at,
  }
})
