import pg from 'pg'
import { address, invitation } from '../server/domain/access.ts'

const email = address.safeParse(process.argv[2])
const option = process.argv[3]
if (!email.success || (option && !['--reset', '--admin'].includes(option)) || process.argv.length > 4) {
  throw new Error('pnpm invite adresse@example.com [--admin | --reset]')
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquante')
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
try {
  const purpose = option === '--reset' ? 'reset' : option === '--admin' ? 'admin' : 'join'
  const link = await invitation(pool, email.data, purpose)
  if (!link) throw new Error('Vérifier le compte existant et le type d’invitation.')
  console.log('Lien privé à usage unique pour %s (%s)', email.data, purpose === 'reset' ? '1 h' : '48 h')
  console.log(link)
} finally {
  await pool.end()
}
