import { z } from 'zod'
import { address, digest, secret } from '../../domain/access'
import { cookieName, secureCookie } from '../../utils/auth'
import { pool } from '../../utils/db'
import { verifyPassword } from '../../utils/password'
import { body, failure } from '../../utils/request'

async function throttle(key: string, limit: number) {
  const result = await pool.query(`
    INSERT INTO login_attempts AS a VALUES($1, 1, now() + interval '10 minutes')
    ON CONFLICT(key) DO UPDATE SET
      attempts = CASE WHEN a.expires_at <= now() THEN 1 ELSE a.attempts+1 END,
      expires_at = CASE WHEN a.expires_at <= now() THEN excluded.expires_at ELSE a.expires_at END
    RETURNING attempts`, [digest(key)])
  if (result.rows[0].attempts > limit) failure(429, 'Trop de tentatives. Réessayez dans dix minutes.')
}

export default defineEventHandler(async event => {
  const { email, password } = await body(event, z.strictObject({
    email: address, password: z.string().min(1).max(256),
  }))
  await throttle('ip/' + getRequestIP(event), 120)
  await throttle('email/' + email, 10)
  const { rows } = await pool.query('SELECT id,password_hash FROM members WHERE email=$1', [email])
  const member = rows[0]
  if (!await verifyPassword(password, member?.password_hash)) failure(401, 'Adresse e-mail ou mot de passe incorrect.')
  const session = secret()
  const created = await pool.query(`
    INSERT INTO sessions(member_id, digest)
    SELECT id, $2 FROM members WHERE id=$1 AND password_hash=$3 FOR SHARE`,
  [member.id, digest(session), member.password_hash])
  if (!created.rowCount) failure(401, 'Reconnectez-vous.')
  await pool.query('DELETE FROM login_attempts WHERE key=$1 OR expires_at < now()', [digest('email/' + email)])
  setCookie(event, cookieName(), session, {
    httpOnly: true, secure: secureCookie(), sameSite: 'lax', path: '/', maxAge: 14 * 86400,
  })
  return { ok: true }
})
