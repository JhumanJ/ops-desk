import { getCookie, getHeader, type H3Event } from 'h3'
import { appOrigin, digest } from '../domain/access'
import { pool } from './db'
import { failure } from './request'

export type Actor = {
  id: string
  name: string
  email: string
  is_admin: boolean
  session_id: string | null
  agent_id: string | null
  agent_name: string | null
  can_write: boolean
  expires_at: Date
}

export const secureCookie = () => appOrigin().startsWith('https:')
export const cookieName = () => secureCookie() ? '__Host-ops_session' : 'ops_session'

export async function requireActor(event: H3Event, scope: 'read' | 'write' | 'human' = 'read') {
  const header = getHeader(event, 'authorization')
  let actor: Actor | undefined
  if (header !== undefined) {
    if (scope === 'human') failure(403, 'A personal session is required.')
    const token = /^Bearer (ops_[\w-]{43})$/.exec(header)?.[1]
    if (token) {
      const result = await pool.query<Actor>(`
        SELECT m.id, m.name, m.email, m.is_admin, NULL AS session_id, t.id AS agent_id,
          t.name AS agent_name, t.can_write, t.expires_at
        FROM agent_tokens t JOIN members m ON m.id=t.member_id
        WHERE t.digest=$1 AND t.revoked_at IS NULL AND t.expires_at>now()`, [digest(token)])
      actor = result.rows[0]
    }
  } else {
    const session = getCookie(event, cookieName())
    if (session) {
      const result = await pool.query<Actor>(`
        SELECT m.id, m.name, m.email, m.is_admin, s.id AS session_id, NULL AS agent_id,
          NULL AS agent_name, true AS can_write, s.expires_at
        FROM sessions s JOIN members m ON m.id=s.member_id
        WHERE s.digest=$1 AND s.expires_at>now()`, [digest(session)])
      actor = result.rows[0]
    }
  }
  if (!actor) failure(401, 'Authentication required.')
  if (scope === 'write' && !actor.can_write) failure(403, 'Write access required.')
  return actor
}
