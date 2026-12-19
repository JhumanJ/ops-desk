import { z } from 'zod'
import { address, invitation } from '../../domain/access'
import { requireActor } from '../../utils/auth'
import { pool } from '../../utils/db'
import { body, failure } from '../../utils/request'

export default defineEventHandler(async event => {
  const actor = await requireActor(event, 'human')
  if (!actor.is_admin) failure(403, 'Administrator access required.')
  const { email } = await body(event, z.strictObject({ email: address }))
  const link = await invitation(pool, email, 'join')
  if (!link) failure(409, 'This account already exists or an administrator invitation is pending.')
  return { email, link }
})
