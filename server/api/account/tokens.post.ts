import { z } from 'zod'
import { defaultAgentWrite } from '../../../shared/records'
import { digest, secret } from '../../domain/access'
import { requireActor } from '../../utils/auth'
import { pool } from '../../utils/db'
import { body } from '../../utils/request'

export default defineEventHandler(async event => {
  const actor = await requireActor(event, 'human')
  const { name, can_write } = await body(event, z.strictObject({
    name: z.string().trim().min(1).max(80), can_write: z.boolean().default(defaultAgentWrite),
  }))
  const token = 'ops_' + secret()
  const { rows } = await pool.query(`
    INSERT INTO agent_tokens(member_id, name, digest, can_write)
    VALUES($1,$2,$3,$4) RETURNING id,expires_at`, [actor.id, name, digest(token), can_write])
  return { token, ...rows[0] }
})
