import { requireActor } from '../../utils/auth'
import { pool } from '../../utils/db'

export default defineEventHandler(async event => {
  const actor = await requireActor(event, 'human')
  const result = await pool.query(`
    SELECT id,name,can_write,expires_at,created_at FROM agent_tokens
    WHERE member_id=$1 AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC`, [actor.id])
  return result.rows
})
