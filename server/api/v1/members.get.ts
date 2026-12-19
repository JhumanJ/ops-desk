import { requireActor } from '../../utils/auth'
import { pool } from '../../utils/db'

export default defineEventHandler(async event => {
  await requireActor(event)
  return (await pool.query('SELECT id,name FROM members ORDER BY lower(name),id')).rows
})
