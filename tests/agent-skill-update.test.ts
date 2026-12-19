import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { zipSync } from 'fflate'
import { expect, test } from 'vitest'

const exec = promisify(execFile)
const files = ['SKILL.md', 'references/operations.md', 'scripts/api.mjs', 'scripts/update.mjs']
const source = new URL('../skills/ops-desk/', import.meta.url)
const token = 'ops_' + 'a'.repeat(43)

test('updates an installed skill from its own origin and leaves a usable copy on failure', async () => {
  const installation = await mkdtemp(join(tmpdir(), 'desk-skill-test-'))
  let archiveRequests = 0
  let conditionalRequests = 0
  let failDownload = false
  let invalidArchive = false
  const filesByPath = Object.fromEntries(await Promise.all(files.map(async file => [
    'ops-desk/' + file,
    await readFile(new URL(file, source))
  ])))
  const original = filesByPath['ops-desk/SKILL.md'].toString()
  const updated = original + '\n<!-- updated fixture -->\n'
  filesByPath['ops-desk/SKILL.md'] = Buffer.from(updated)
  const archive = Buffer.from(zipSync(filesByPath))
  const version = createHash('sha256').update(archive).digest('hex')
  const etag = `"${version}"`

  const server = createServer((request, response) => {
    if (request.headers.authorization !== 'Bearer ' + token) {
      response.writeHead(401).end()
      return
    }
    if (request.url === '/api/v1/agent') {
      response.writeHead(200).end('{"scopes":["read"]}')
      return
    }
    if (request.url !== '/api/v1/agent/skill.zip') {
      response.writeHead(404).end()
      return
    }
    archiveRequests += 1
    if (failDownload) {
      response.writeHead(503).end()
      return
    }
    if (request.headers['if-none-match'] === etag) {
      conditionalRequests += 1
      response.writeHead(304, { ETag: etag }).end()
      return
    }
    response.writeHead(200, {
      ETag: etag,
      'Content-Disposition': `attachment; filename="ops-desk-${version}.zip"`
    }).end(invalidArchive ? Buffer.from('archive altérée') : archive)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))

  try {
    await cp(source, installation, { recursive: true })
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    const originPath = join(installation, 'origin.txt')
    const statePath = join(installation, '.update-state.json')
    const skillPath = join(installation, 'SKILL.md')
    await writeFile(originPath, origin + '\n')
    await writeFile(join(installation, 'local.txt'), 'préférence locale')
    const env = { ...process.env, OPS_DESK_TOKEN: token, OPS_DESK_URL: origin, OPS_DESK_AUTO_UPDATE: '1' }
    const invoke = (...args: string[]) => exec(process.execPath, [join(installation, 'scripts/api.mjs'), ...args], { env })
    const expire = async () => {
      const state = JSON.parse(await readFile(statePath, 'utf8'))
      await writeFile(statePath, JSON.stringify({ ...state, checkedAt: 0 }))
    }

    const first = await invoke('GET', '/agent')
    expect(JSON.parse(first.stdout)).toEqual({ scopes: ['read'] })
    expect(first.stderr).toContain('Relire SKILL.md')
    expect(await readFile(skillPath, 'utf8')).toBe(updated)
    expect(await readFile(originPath, 'utf8')).toBe(origin + '\n')
    expect(await readFile(join(installation, 'local.txt'), 'utf8')).toBe('préférence locale')
    expect(archiveRequests).toBe(1)

    await invoke('GET', '/agent')
    expect(archiveRequests).toBe(1)
    await expire()
    await invoke('GET', '/agent')
    expect(conditionalRequests).toBe(1)

    invalidArchive = true
    await expect(invoke('update')).rejects.toMatchObject({ stderr: expect.stringContaining('SHA-256') })
    expect(await readFile(skillPath, 'utf8')).toBe(updated)
    invalidArchive = false

    failDownload = true
    await expire()
    const unavailable = await invoke('GET', '/agent')
    expect(unavailable.stderr).toContain('HTTP 503')
    expect(JSON.parse(unavailable.stdout)).toEqual({ scopes: ['read'] })
    expect(await readFile(skillPath, 'utf8')).toBe(updated)

    const count = archiveRequests
    await writeFile(originPath, 'https://other.example.test\n')
    await expect(invoke('GET', '/agent')).rejects.toMatchObject({ stderr: expect.stringContaining('origine enregistrée') })
    await expect(invoke('update')).rejects.toMatchObject({ stderr: expect.stringContaining('origine enregistrée') })
    expect(archiveRequests).toBe(count)
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    await rm(installation, { recursive: true, force: true })
  }
}, 15_000)
