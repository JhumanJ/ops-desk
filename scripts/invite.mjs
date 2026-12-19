import pg from 'pg'
import { address, invitation } from '../server/domain/access.ts'

const email = address.safeParse(process.argv[2])
const option = process.argv[3]
if (!email.success || (option && !['--reset', '--admin'].includes(option)) || process.argv.length > 4) {
  throw new Error('pnpm invite you@example.org [--admin | --reset]')
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
try {
  const purpose = option === '--reset' ? 'reset' : option === '--admin' ? 'admin' : 'join'
  const link = await invitation(pool, email.data, purpose)
  if (!link) throw new Error('Check the existing account and the invitation type.')
  console.log('Private, single-use link for %s (expires in %s)', email.data, purpose === 'reset' ? '1 hour' : '48 hours')
  console.log(link)
} finally {
  await pool.end()
}
