import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 15_000,
  statement_timeout: 15_000
})

pool.on('error', () => {
  console.error('Une connexion PostgreSQL inactive a échoué')
})

export async function transaction<T>(work: (db: pg.PoolClient) => Promise<T>) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const result = await work(db)
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}
