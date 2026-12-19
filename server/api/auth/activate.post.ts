import { z } from 'zod'
import { digest } from '../../domain/access'
import { transaction } from '../../utils/db'
import { encodePassword } from '../../utils/password'
import { body, failure } from '../../utils/request'

export default defineEventHandler(async event => {
  const data = await body(event, z.strictObject({
    code: z.string().regex(/^[\w-]{43}$/),
    name: z.string().trim().min(1).max(100).optional(),
    password: z.string().min(15).max(256),
  }))
  return transaction(async db => {
    const { rows } = await db.query(`
      DELETE FROM invitations WHERE digest=$1 AND expires_at>now() RETURNING email,purpose`, [digest(data.code)])
    const invite = rows[0]
    if (!invite) failure(410, 'This link has expired or has already been used.')
    const hash = await encodePassword(data.password)
    if (invite.purpose === 'reset') {
      const result = await db.query('UPDATE members SET password_hash=$1 WHERE email=$2 RETURNING id', [hash, invite.email])
      if (!result.rowCount) failure(410, 'Account not found.')
      const member = result.rows[0].id
      await db.query('DELETE FROM sessions WHERE member_id=$1', [member])
      await db.query('UPDATE agent_tokens SET revoked_at=now() WHERE member_id=$1 AND revoked_at IS NULL', [member])
      await db.query('DELETE FROM login_attempts WHERE key=$1', [digest('email/' + invite.email)])
    } else {
      if (!data.name) failure(422, 'Enter your name.')
      await db.query('INSERT INTO members(email,name,password_hash,is_admin) VALUES($1,$2,$3,$4)',
        [invite.email, data.name, hash, invite.purpose === 'admin'])
    }
    return { email: invite.email }
  })
})
