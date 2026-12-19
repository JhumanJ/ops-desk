import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { parseEnv } from 'node:util'

// Use separate ports and a separate Compose volume for each new copy of the template.
async function availablePort(preferred) {
  const probe = createServer()
  try {
    probe.listen(preferred, '127.0.0.1')
    await once(probe, 'listening')
    return probe.address().port
  } catch (error) {
    if (error.code === 'EADDRINUSE' && preferred) return availablePort(0)
    throw error
  } finally {
    if (probe.listening) await new Promise(resolve => probe.close(resolve))
  }
}

async function prepare() {
  if (!existsSync('node_modules/nuxt')) throw new Error('Lancez d’abord pnpm install --frozen-lockfile.')
  if (!existsSync('.env')) {
    if (process.env.DATABASE_URL || process.env.APP_ORIGIN || process.env.COMPOSE_PROJECT_NAME) {
      throw new Error('Ce terminal définit déjà une instance. Ouvrez un terminal sans ces variables pour lancer une copie locale.')
    }
    const port = await availablePort(3030)
    let databasePort = await availablePort(55438)
    while (databasePort === port) databasePort = await availablePort(0)
    const password = randomBytes(24).toString('hex')
    const database = `postgres://desk:${password}@127.0.0.1:${databasePort}/desk`
    await writeFile('.env', [
      'COMPOSE_PROJECT_NAME=ops-desk-' + randomBytes(6).toString('hex'),
      'DESK_DB_PORT=' + databasePort,
      'POSTGRES_PASSWORD=' + password,
      'DATABASE_URL=' + database,
      'TEST_DATABASE_URL=' + database,
      'APP_ORIGIN=http://127.0.0.1:' + port,
      'PORT=' + port,
      'NUXT_PUBLIC_APP_NAME="Ops Desk"',
      '',
    ].join('\n'), { flag: 'wx', mode: 0o600 })
    console.log('Configuration locale créée dans .env. Conservez ce fichier privé.')
  }

  const config = parseEnv(await readFile('.env','utf8'))
  const env = { ...config, ...process.env }
  const database = URL.parse(config.DATABASE_URL ?? '')
  const port = config.PORT || '3030'
  const databasePort = config.DESK_DB_PORT || '55438'
  if (!database || database.protocol !== 'postgres:' || database.hostname !== '127.0.0.1' ||
    database.port !== databasePort || database.pathname !== '/desk' || database.search || database.hash ||
    database.username !== 'desk' || database.password !== (config.POSTGRES_PASSWORD || 'desk') ||
    config.APP_ORIGIN !== 'http://127.0.0.1:' + port || !URL.canParse(config.APP_ORIGIN) ||
    port === databasePort || !/^[1-9]\d{0,4}$/.test(port) || env.NUXT_PORT || env.NITRO_PORT ||
    ['APP_ORIGIN','DATABASE_URL','COMPOSE_PROJECT_NAME','DESK_DB_PORT','POSTGRES_PASSWORD','PORT'].some(key => env[key] !== config[key])) {
    throw new Error('pnpm local est réservé au PostgreSQL local de Compose. Vérifiez .env et les variables du terminal. Pour une base personnalisée, suivez le README.')
  }
  execFileSync('docker', ['compose', 'up', '-d', '--wait', 'database'], { env, stdio: 'inherit' })
  execFileSync(process.execPath, ['scripts/migrate.mjs'], { env, stdio: 'inherit' })
  console.log('Ouvrez ' + config.APP_ORIGIN + ' une fois le serveur prêt.')
  console.log('Premier lancement ? Dans un second terminal privé, lancez pnpm invite votre@adresse.fr --admin avec votre adresse.')
}

prepare().catch(error => {
  console.error(error.code === 'ENOENT' && error.path === 'docker' ? 'Installez et démarrez Docker avec Compose.' : error.message)
  process.exitCode = 1
})
