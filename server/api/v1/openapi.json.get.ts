import contract from '../../../docs/openapi.json'
import { requireActor } from '../../utils/auth'

export default defineEventHandler(async event => {
  const actor = await requireActor(event)
  if (actor.can_write) return contract
  const paths = Object.fromEntries(Object.entries(contract.paths).map(([path, operations]) => [
    path, Object.fromEntries(Object.entries(operations).filter(([, op]) => op['x-agent-scope'] === 'read')),
  ]))
  return { ...contract, paths }
})
