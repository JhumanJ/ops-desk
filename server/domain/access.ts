import { z } from 'zod'
import { createHash, randomBytes } from 'node:crypto'
import type { Pool } from 'pg'

export const address = z.string().trim().toLowerCase().pipe(z.email().max(254))
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export const secret = () => randomBytes(32).toString('base64url')

export function appOrigin() {
  const url = URL.parse(process.env.APP_ORIGIN || '')
  if (!url || url.origin !== process.env.APP_ORIGIN ||
    !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('APP_ORIGIN must be an HTTPS origin or a local HTTP origin with no trailing slash.')
  }
  return url.origin
}

export async function invitation(db: Pool, email: string, purpose: 'admin' | 'join' | 'reset') {
  const origin = appOrigin()
  const code = secret()
  const { rowCount } = await db.query(`
    INSERT INTO invitations(email, digest, purpose, expires_at)
    SELECT $1, $2, $3, now() + CASE WHEN $3 = 'reset' THEN interval '1 hour' ELSE interval '48 hours' END
    WHERE EXISTS(SELECT 1 FROM members WHERE email = $1) = ($3 = 'reset')
    ON CONFLICT(email) DO UPDATE SET digest = excluded.digest, purpose = excluded.purpose,
      expires_at = excluded.expires_at
    WHERE invitations.purpose = excluded.purpose`, [email, digest(code), purpose])
  if (!rowCount) return null
  return origin + (purpose === 'reset' ? '/activation?reset=1#' : '/activation#') + code
}
