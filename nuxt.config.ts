import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { zipSync } from 'fflate'

const skillFiles = ['SKILL.md', 'references/operations.md', 'scripts/api.mjs', 'scripts/update.mjs'].map(file => [
  `ops-desk/${file}`, readFileSync(new URL(`./skills/ops-desk/${file}`, import.meta.url))
] as const)
const skillArchive = zipSync(Object.fromEntries(skillFiles), { mtime: new Date(1980, 0, 1) })
const skillVersion = createHash('sha256').update(skillArchive).digest('hex')

export default defineNuxtConfig({
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  devtools: { enabled: false },
  telemetry: false,
  runtimeConfig: { agentSkillVersion: skillVersion, public: { appName: 'Ops Desk', agentSkillArchiveName: `ops-desk-${skillVersion}.zip` } },
  ui: { fonts: false },
  vite: { worker: { format: 'es' } },
  nitro: {
    preset: 'node-server',
    hooks: {
      async 'build:before'({ options }) {
        const target = resolve(options.buildDir, 'agent-skill')
        await mkdir(target, { recursive: true })
        await writeFile(resolve(target, 'ops-desk.zip'), skillArchive)
        options.serverAssets.push({ baseName: 'agent-skill', dir: target, pattern: 'ops-desk.zip' })
      }
    }
  },
  app: {
    head: {
      title: 'Ops Desk',
      htmlAttrs: { lang: 'fr' },
      meta: [{ name: 'robots', content: 'noindex, nofollow' }],
      link: [{ rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' }]
    }
  },
  typescript: { strict: true }
})
