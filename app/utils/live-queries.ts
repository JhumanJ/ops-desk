import type { LiveInvalidation } from '../../shared/live-events'

export function affectsQuery(key: readonly unknown[], change: LiveInvalidation) {
  const [kind, id, target] = key
  const refs = [change.previous, change.current]
  if (kind === 'search') return true
  if (kind === 'meetings') {
    // All list filters, including both sides of a move, see a single post-commit refresh.
    if (id === 'options') return change.resource !== 'meetings'
    if (id === 'comments') return change.resource === 'members' ||
      (change.resource === 'meetings' && refs.some(ref => ref?.id === target))
    if (change.resource !== 'meetings' || id === 'list') return true
    return refs.some(ref => ref?.id === target)
  }
  if (change.resource === 'meetings') return false
  if (kind === change.resource || (change.resource === 'organizations' && kind === 'clients')) {
    return typeof id !== 'string' || refs.some(ref => ref?.id === id)
  }
  // Client counts, including the former parent after a move.
  if ((kind === 'clients' || kind === 'organizations') && ['contacts', 'tasks'].includes(change.resource)) {
    return refs.some(ref => ref?.clientId && (typeof id !== 'string' || ref.clientId === id))
  }
  if (kind === 'tasks') return ['members','clients','contacts','organizations'].includes(change.resource)
  return kind === 'contacts' && ['organizations', 'clients'].includes(change.resource)
}
