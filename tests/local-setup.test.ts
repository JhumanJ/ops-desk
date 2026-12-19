import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from 'vitest'

test('the local launcher leaves a custom database configuration untouched and stops before Docker', () => {
  const script = resolve('scripts/prepare-local.mjs')
  const cwd = mkdtempSync(join(tmpdir(), 'desk-setup-'))
  const config = 'DATABASE_URL=postgres://desk:desk@db.example.org:55438/desk\nAPP_ORIGIN=http://127.0.0.1:3030\n'
  try {
    mkdirSync(join(cwd, 'node_modules/nuxt'), { recursive: true })
    writeFileSync(join(cwd, '.env'), config)
    expect(() => execFileSync(process.execPath,[script], { cwd, env: { PATH: '' }, stdio: 'pipe' }))
      .toThrow('pnpm local est réservé')
    expect(readFileSync(join(cwd, '.env'),'utf8')).toBe(config)
  } finally {
    rmSync(cwd, { force: true, recursive: true })
  }
})
