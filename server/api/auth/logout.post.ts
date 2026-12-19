import { cookieName, requireActor, secureCookie } from '../../utils/auth'
import { pool } from '../../utils/db'

export default defineEventHandler(async event => {
  const actor = await requireActor(event, 'human')
  await pool.query('DELETE FROM sessions WHERE id=$1', [actor.session_id])
  deleteCookie(event, cookieName(), { path: '/', secure: secureCookie() })
  return { ok: true }
})
