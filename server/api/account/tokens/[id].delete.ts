import { z } from 'zod'
import { requireActor } from '../../../utils/auth'
import { pool } from '../../../utils/db'
import { failure, parse } from '../../../utils/request'

export default defineEventHandler(async event => {
  const actor = await requireActor(event, 'human')
  const id = parse(z.uuid(), getRouterParam(event, 'id'))
  const result = await pool.query(`
    UPDATE agent_tokens SET revoked_at=now()
    WHERE id=$1 AND member_id=$2 AND revoked_at IS NULL`, [id, actor.id])
  if (!result.rowCount) failure(404, 'Jeton introuvable.')
  return { ok: true }
})
