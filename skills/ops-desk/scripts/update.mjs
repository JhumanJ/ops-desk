import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstat, mkdir, mkdtemp, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = fileURLToPath(new URL('../', import.meta.url))
const interval = 15 * 60_000
const archiveLimit = 512 * 1024
const fileLimit = 256 * 1024
const files = ['scripts/update.mjs', 'scripts/api.mjs', 'references/operations.md', 'SKILL.md']

function onlyMissing(error) {
  if (error.code !== 'ENOENT') throw error
  return null
}

async function readState(statePath, origin) {
  const raw = await readFile(statePath, 'utf8').catch(onlyMissing)
  try {
    const state = JSON.parse(raw)
    if (state?.origin === origin && typeof state.checkedAt === 'number' &&
      (state.version === null || /^[a-f0-9]{64}$/.test(state.version))) return state
  } catch {
    // An interrupted or older installation can check again without a validator.
  }
  return { origin, version: null, checkedAt: 0 }
}

async function lockUpdate(lock) {
  try {
    await mkdir(lock, { mode: 0o700 })
    return true
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    const existing = await lstat(lock).catch(onlyMissing)
    // An interrupted updater must not block later invocations indefinitely.
    if (existing?.isDirectory() && Date.now() - existing.mtimeMs > interval) {
      await rmdir(lock).catch(onlyMissing)
      return lockUpdate(lock)
    }
    return false
  }
}

async function saveState(stage, statePath, state) {
  const next = path.join(stage, 'state.json')
  await writeFile(next, JSON.stringify({ ...state, checkedAt: Date.now() }), { mode: 0o600 })
  await rename(next, statePath)
}

async function readArchive(response) {
  const version = /^attachment; filename="ops-desk-([a-f0-9]{64})\.zip"$/.exec(response.headers.get('content-disposition') ?? '')?.[1]
  const etag = response.headers.get('etag')
  if (!version || (etag && etag !== `"${version}"`) || !response.body) {
    await response.body?.cancel()
    throw new Error('version de l’archive invalide')
  }

  const chunks = []
  let length = 0
  for await (const chunk of response.body) {
    length += chunk.byteLength
    if (length > archiveLimit) throw new Error('archive trop volumineuse')
    chunks.push(chunk)
  }
  const bytes = Buffer.concat(chunks, length)
  if (createHash('sha256').update(bytes).digest('hex') !== version) {
    throw new Error('empreinte SHA-256 de l’archive incorrecte')
  }
  return { bytes, version }
}

async function prepareFiles(stage, zip) {
  const options = { timeout: 5_000, maxBuffer: fileLimit }
  const { stdout } = await run('unzip', ['-Z1', zip], options)
  const entries = stdout.trim().split('\n')
  if (entries.length !== files.length || files.some(file => !entries.includes('ops-desk/' + file))) {
    throw new Error('contenu de l’archive incompatible')
  }

  for (const directory of ['scripts', 'references']) {
    const target = path.join(root, directory)
    await mkdir(target, { recursive: true })
    if (!(await lstat(target)).isDirectory()) throw new Error('dossier du skill inattendu')
  }

  const replacements = []
  for (const [index, file] of files.entries()) {
    const target = path.join(root, file)
    const previous = await lstat(target).catch(onlyMissing)
    if (previous && !previous.isFile()) throw new Error('fichier du skill inattendu')
    const { stdout: bytes } = await run('unzip', ['-p', zip, 'ops-desk/' + file], { ...options, encoding: 'buffer' })
    if (!bytes.length) throw new Error('fichier du skill vide')
    const original = previous ? await readFile(target) : null
    if (original?.equals(bytes)) continue
    const next = path.join(stage, `next-${index}${path.extname(file)}`)
    const backup = original ? path.join(stage, `previous-${index}`) : null
    if (backup) await writeFile(backup, original, { mode: previous.mode & 0o777 })
    await writeFile(next, bytes, { mode: 0o644 })
    if (file.endsWith('.mjs')) await run(process.execPath, ['--check', next], options)
    replacements.push({ target, next, backup })
  }
  return replacements
}

async function replaceFiles(replacements, commit) {
  const replaced = []
  try {
    for (const file of replacements) {
      await rename(file.next, file.target)
      replaced.push(file)
    }
    await commit()
  } catch (error) {
    for (const { target, backup } of replaced.reverse()) {
      if (backup) await rename(backup, target)
      else await rm(target)
    }
    throw error
  }
}

export async function updateSkill({ origin, token, force }) {
  const statePath = path.join(root, '.update-state.json')
  const lock = path.join(root, '.update-lock')
  const current = await readState(statePath, origin.origin)
  const elapsed = Date.now() - current.checkedAt
  if (!force && elapsed >= 0 && elapsed < interval) return 'cached'
  if (!await lockUpdate(lock)) return 'busy'

  let stage
  try {
    stage = await mkdtemp(path.join(root, '.update-'))
    const response = await fetch(new URL('/api/v1/agent/skill.zip', origin), {
      headers: {
        Authorization: 'Bearer ' + token,
        ...(!force && current.version && { 'If-None-Match': `"${current.version}"` })
      },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000)
    })
    if (response.status === 304 && current.version) {
      await saveState(stage, statePath, current)
      return 'current'
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(`archive HTTP ${response.status}`)
    }

    const { bytes, version } = await readArchive(response)
    const zip = path.join(stage, 'skill.zip')
    await writeFile(zip, bytes, { mode: 0o600 })
    const replacements = await prepareFiles(stage, zip)
    await replaceFiles(replacements, () => saveState(stage, statePath, { ...current, version }))
    return replacements.length ? 'updated' : 'current'
  } catch (error) {
    if (stage) await saveState(stage, statePath, current).catch(() => undefined)
    if (error.code === 'ENOENT' && error.path === 'unzip') throw new Error('la commande unzip est introuvable')
    throw error
  } finally {
    try {
      if (stage) await rm(stage, { recursive: true, force: true })
    } finally {
      await rmdir(lock)
    }
  }
}
