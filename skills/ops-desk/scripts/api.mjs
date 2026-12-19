import { openAsBlob } from 'node:fs'
import { basename } from 'node:path'
import { readFile } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { buffer } from 'node:stream/consumers'
import { parseArgs } from 'node:util'
import { updateSkill } from './update.mjs'

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { json: { type: 'string' }, file: { type: 'string' } } })
  const [method, path] = positionals
  const updating = method === 'update' && positionals.length === 1 && !values.json && !values.file
  if (!updating && (positionals.length !== 2 || !['GET','POST','PATCH','DELETE'].includes(method) ||
    !path.startsWith('/') || path.startsWith('//') || (method === 'GET') === Boolean(values.json || values.file) ||
    (values.file && (values.json || method !== 'POST' || !/^\/(?:api\/v1\/)?meetings\/attachments$/.test(path))))) {
    throw new Error('Usage: node api.mjs update | GET /route | <POST|PATCH|DELETE> /route --json <fichier|-> | POST /meetings/attachments --file <fichier>')
  }
  const saved = await readFile(new URL('../origin.txt', import.meta.url), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
    return ''
  })
  const origin = URL.parse((process.env.OPS_DESK_URL ?? saved).trim())
  if (!origin || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password ||
    !(origin.protocol === 'https:' ||
      (origin.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))) {
    throw new Error('Configurer une origine HTTPS ou HTTP locale dans origin.txt ou OPS_DESK_URL.')
  }
  const token = process.env.OPS_DESK_TOKEN?.trim()
  if (!/^ops_[\w-]{43}$/.test(token ?? '')) throw new Error('Configurer OPS_DESK_TOKEN dans le gestionnaire de secrets.')
  const url = updating ? null : new URL(path.startsWith('/api/v1/') ? path : '/api/v1' + path, origin)
  if (url && (url.origin !== origin.origin || !url.pathname.startsWith('/api/v1/') || url.hash)) {
    throw new Error('Chemin API invalide.')
  }
  const installed = URL.parse(saved.trim())
  if (installed && installed.href !== origin.href) {
    throw new Error('Cette adresse diffère de l’origine enregistrée dans origin.txt.')
  }
  if (updating || (installed && process.env.OPS_DESK_AUTO_UPDATE !== '0')) {
    if (!installed) throw new Error('La mise à jour exige l’origine enregistrée dans origin.txt.')
    try {
      const status = await updateSkill({ origin, token, force: updating })
      if (status === 'updated') console.error('Skill mis à jour. Relire SKILL.md avant de poursuivre.')
      if (updating) console.log(JSON.stringify({ status }))
    } catch (error) {
      if (updating) throw error
      console.error('Mise à jour indisponible. ' + error.message)
    }
  }
  if (updating) return
  const headers = { Authorization: 'Bearer ' + token }
  let body
  if (values.json) {
    body = values.json === '-' ? await buffer(process.stdin) : await readFile(values.json)
    JSON.parse(body.toString('utf8'))
    headers['Content-Type'] = 'application/json'
  }
  if (values.file) {
    body = new FormData()
    body.set('file', await openAsBlob(values.file), basename(values.file))
  }
  const response = await fetch(url, { method, headers, body, redirect: 'error', signal: AbortSignal.timeout(values.file ? 300000 : 30000) })
  if (response.ok && response.headers.has('content-disposition') && process.stdout.isTTY) {
    throw new Error('Rediriger le téléchargement vers un fichier.')
  }
  if (!response.ok) {
    console.error('HTTP ' + response.status)
    process.exitCode = 1
  }
  if (response.body) await pipeline(response.body, response.ok ? process.stdout : process.stderr, { end: false })
}

main().catch(error => {
  console.error(error instanceof SyntaxError ? 'JSON invalide.' : error.message)
  process.exitCode = 1
})
