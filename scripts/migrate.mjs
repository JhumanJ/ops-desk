import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 })
const client = await pool.connect()
try {
  await client.query('SELECT pg_advisory_lock(36527453)')
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())')
  const directory = new URL('../db/migrations/', import.meta.url)
  for (const name of (await readdir(directory)).filter(name => /^\d{3}-[a-z-]+\.sql$/.test(name)).sort()) {
    const sql = await readFile(new URL(name, directory), 'utf8')
    const checksum = createHash('sha256').update(sql).digest('hex')
    const found = await client.query('SELECT checksum FROM schema_migrations WHERE name = $1', [name])
    if (found.rowCount) {
      if (found.rows[0].checksum !== checksum) throw new Error(`Applied migration was changed: ${name}`)
      continue
    }
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum])
      await client.query('COMMIT')
      console.log(`Applied ${name}`)
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    }
  }
} finally {
  client.release(true)
  await pool.end()
}
