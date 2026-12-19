import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { chromium } from 'playwright'
import pg from 'pg'
import { checkMigration, testMeetings } from './meetings-e2e.mjs'

const exec = promisify(execFile)
const url = new URL(process.env.TEST_DATABASE_URL || 'postgres://desk:desk@127.0.0.1:55438/desk')
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.search) {
  throw new Error('Tests require a dedicated local PostgreSQL instance.')
}
const admin = new pg.Client({ connectionString: url.href })
const db = 'test_desk_' + randomUUID().replaceAll('-', '')
url.pathname = '/' + db
const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const port = String(probe.address().port)
await new Promise(resolve => probe.close(resolve))
const origin = 'http://127.0.0.1:' + port
const env = {
  ...process.env, APP_ORIGIN: origin, DATABASE_URL: url.href, HOST: '127.0.0.1', PORT: port,
  NITRO_PORT: port, NITRO_HOST: '127.0.0.1',
}
const temp = await mkdtemp(join(tmpdir(), 'desk-e2e-'))
const email = 'admin@example.test'
const password = randomUUID()
const node = (...args) => exec(process.execPath, args, { env })
const invite = async option => (await node('scripts/invite.mjs', email, option)).stdout.trim().split('\n').pop()

async function api(path, { method = 'GET', body, token, cookie, status = 200, headers } = {}) {
  const result = await fetch(origin + '/api/' + path, {
    method,
    headers: {
      ...(token && { authorization: 'Bearer ' + token }), ...(cookie && { cookie, origin }),
      ...(body && { 'content-type': 'application/json' }), ...headers,
    },
    body: body && JSON.stringify(body),
  })
  assert.equal(result.status, status, method + ' ' + path + ' → ' + result.status + ' (expected ' + status + ')')
  return result
}

async function checkTwoMembers(browser, first, colleague, password) {
  // A separate browser context signs in independently and listens without SharedWorker.
  // The app keeps its English defaults even with a different browser locale.
  const context = await browser.newContext({ locale: 'es-ES' })
  try {
    await context.addInitScript(() => { Object.defineProperty(window, 'SharedWorker', { value: undefined }) })
    const second = await context.newPage()
    second.setDefaultTimeout(10_000)
    const errors = []
    second.on('pageerror', error => errors.push(error.message))
    await second.goto(origin + '/meetings?view=calendar&month=2027-01')
    await second.getByLabel('Email address').fill(colleague.email)
    await second.getByLabel('Password', { exact: true }).fill(password)
    await second.getByRole('button', { name: 'Sign in' }).click()
    await second.waitForURL(origin + '/meetings?view=calendar&month=2027-01')
    await second.getByRole('tab', { name: 'Calendar' }).waitFor()
    assert.equal(await second.locator('html').getAttribute('lang'), 'en')
    const calendar = second.getByRole('region', { name: 'Calendar for January 2027' })
    await calendar.getByText('Mon', { exact: true }).waitFor()
    await calendar.getByRole('button', { name: 'Jan 1, 2027, 0 meetings', exact: true }).waitFor()
    await second.getByRole('link', { name: 'Tasks', exact: true }).click()
    await second.getByRole('button', { name: 'New task' }).waitFor()
    let reloads = 0
    const navigation = request => { if (request.isNavigationRequest()) reloads++ }
    first.on('request', navigation)
    second.on('request', navigation)
    const title = 'Review the proposal together'
    try {
      await first.getByRole('button', { name: 'New task' }).click()
      await first.getByRole('dialog').getByLabel('Title').fill(title)
      await first.getByRole('button', { name: 'Create', exact: true }).click()
      const initial = first.getByRole('link', { name: title, exact: true })
      await initial.waitFor()
      await second.getByRole('link', { name: title, exact: true }).waitFor()
      await second.getByRole('button', { name: 'Complete ' + title }).click()
      await initial.waitFor({ state: 'hidden' })
      assert.equal(reloads, 0)
      assert.deepEqual(errors, [])
    } finally {
      first.off('request', navigation)
      second.off('request', navigation)
    }
  } finally {
    await context.close()
  }
  console.log('✓ Two members create and complete a task in real time without reloading, with and without SharedWorker')
}

async function scenario(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'en-US' })
  const errors = []
  const conflicts = []
  page.on('response', r => {
    if (r.status() === 409) conflicts.push(new URL(r.url()).pathname)
  })
  if (process.env.DEBUG_TEST) {
    page.on('response', r => { if (r.url().includes('/api/v1/')) console.log(r.status(), new URL(r.url()).pathname) })
    page.on('pageerror', e => console.error(e.message))
  }
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource: the server responded with a status of 409')) errors.push(msg.text()) })
  page.setDefaultTimeout(9000)
  const button = name => page.getByRole('button', { name, exact: true })
  const link = name => page.getByRole('link', { name, exact: true })
  const field = name => page.getByLabel(name, { exact: true })
  const profile = button('Alex Example · Account settings')
  const settings = page.getByRole('dialog', { name: 'Account settings', exact: true })
  const tab = name => settings.getByRole('tab', { name, exact: true })
  const shortcuts = settings.getByRole('switch', { name: 'Single-key shortcuts' })
  async function closeSettings() {
    await button('Close account settings').click()
    await settings.waitFor({ state: 'hidden' })
    await page.waitForURL('**/tasks')
  }

  const unauthenticated = await api('v1/clients', { status: 401 })
  assert.equal((await unauthenticated.json()).data.message, 'Authentication required.')
  await api('v1/agent/skill.zip', { status: 401 })
  const activation = await invite('--admin')
  let activationLogged = false
  page.on('console', msg => { if (msg.text().includes(activation.split('#')[1])) activationLogged = true })
  await page.goto(activation)
  await field('Your name').fill('Alex Example')
  await field('Password').evaluate(input => {
    const options = { bubbles: true, cancelable: true }
    input.dispatchEvent(new Event('keydown', options))
    input.dispatchEvent(Object.assign(new Event('keydown', options), { key: 'n' }))
    document.body.dispatchEvent(new Event('keydown', options))
    for (const value of [undefined, 'invalid']) {
      const event = new KeyboardEvent('keydown', { ...options, key: 'x' })
      document.body.dispatchEvent(Object.defineProperty(event, 'getModifierState', { value }))
    }
  })
  await field('Password').fill(password)
  await field('Confirm password').fill(password)
  await button('Activate my account').click()
  await page.waitForURL('**/login')
  assert.equal(activationLogged, false, 'The private code must stay out of the console')
  assert.deepEqual(errors, [])
  assert.equal(await field('Email address').inputValue(), email)
  await field('Password').fill(password)
  await button('Sign in').click()
  await page.waitForURL('**/tasks')
  const session = (await page.context().cookies()).find(c => c.name === 'ops_session')
  assert.ok(session?.httpOnly)
  const cookie = session.name + '=' + session.value
  const post = (path, body, status = 200) => api(path, { cookie, method: 'POST', body, status }).then(r => r.json())
  await post('auth/activate', { code: activation.split('#')[1], name: 'Alex', password }, 410)
  await api('account/tokens', { cookie, method: 'POST', body: { name: 'Test' }, headers: { origin: 'https://other.invalid' }, status: 403 })
  const sidebar = page.locator('aside')
  assert.equal((await sidebar.boundingBox()).width, 200)
  assert.deepEqual(await sidebar.getByRole('navigation').getByRole('link').allInnerTexts(), ['Tasks', 'Clients', 'Contacts', 'Meetings'])
  assert.equal(await sidebar.getByRole('switch').count(), 0)
  await field('Search').fill('Call')
  await profile.click()
  await settings.waitFor()
  assert.equal(await tab('Account').getAttribute('aria-selected'), 'true')
  await shortcuts.click()
  await page.waitForFunction(() => localStorage.getItem('ops-desk-single-key-shortcuts') === 'off')
  await page.keyboard.press('Escape')
  await settings.waitFor({ state: 'hidden' })
  assert.equal(await field('Search').inputValue(), 'Call')
  assert.equal(await profile.evaluate(el => el === document.activeElement), true)
  await page.keyboard.press('n')
  assert.equal(await page.getByRole('dialog').count(), 0)
  await page.reload()
  await page.waitForFunction(() => !document.querySelector('[aria-keyshortcuts="N"]'))
  await profile.press('Enter')
  assert.equal(await shortcuts.getAttribute('aria-checked'), 'false')
  await shortcuts.click()
  await tab('Team').click()
  await field('Invite a member').fill('colleague@example.test')
  await button('Create link').click()
  const invitation = await page.getByLabel(/Share only with/).inputValue()
  assert.ok(invitation.startsWith(origin + '/activation#'))
  const draft = new URL(await link('Draft email').getAttribute('href'))
  assert.equal(draft.searchParams.get('subject'), 'Join our team')
  assert.ok(draft.searchParams.get('body')?.includes('It expires in 48 hours.'))
  const colleague = await post('auth/activate', { code: invitation.split('#')[1], name: 'Sam Example', password })
  await page.getByRole('listitem').filter({ hasText: 'Sam Example' }).waitFor()
  const login = await api('auth/login', { cookie, method: 'POST', body: { email: colleague.email, password } })
  const other = login.headers.get('set-cookie').split(';')[0]
  await api('account/invite', { cookie: other, method: 'POST', body: { email: 'next@example.test' }, status: 403 })
  console.log('✓ Account setup, sign-in, single-use invitations and roles')

  await tab('Agents').click()
  const download = page.waitForEvent('download')
  await button('Download ZIP').click()
  const downloaded = await download
  const permission = settings.getByRole('checkbox', { name: 'Allow write access' })
  assert.equal(await permission.isChecked(), true)
  await permission.uncheck()
  await field('Agent name').fill('Reader')
  await button('Create token').click()
  const read = await page.getByLabel(/Save this token/).inputValue()
  await settings.getByRole('button', { name: 'Close', exact: true }).click()
  assert.equal(await permission.isChecked(), true)
  await field('Agent name').fill('Assistant')
  await button('Create token').click()
  const token = await page.getByLabel(/Save this token/).inputValue()
  await page.getByText('Assistant', { exact: true }).waitFor()
  const asAgent = async (path, method = 'GET', body, status = 200) =>
    (await api('v1/' + path, { token, method, body, status })).json()
  const me = await asAgent('agent')
  assert.deepEqual(me.scopes, ['read', 'write'])
  assert.equal(me.agent.name, 'Assistant')
  assert.deepEqual((await (await api('v1/agent', { token: read })).json()).scopes, ['read'])
  const defaultToken = await post('account/tokens', { name: 'Default' })
  assert.deepEqual((await (await api('v1/agent', { token: defaultToken.token })).json()).scopes, ['read', 'write'])
  await api('account/tokens/' + defaultToken.id, { cookie, method: 'DELETE', body: {} })
  const docs = await asAgent('openapi.json')
  const readonly = await (await api('v1/openapi.json', { token: read })).json()
  assert.equal(docs.paths['/tasks'].post['x-agent-scope'], 'write')
  assert.ok(!readonly.paths['/tasks'].post)
  assert.equal(readonly.paths['/tasks/{id}'].get.summary, 'Get a record')
  await api('account/tokens', { token, status: 403 })
  await api('account/tokens/' + me.agent.id, { method: 'DELETE', body: {}, cookie: other, status: 404 })
  await api('v1/tasks', { method: 'POST', token: read, cookie, body: { title: 'Test' }, status: 403 })
  console.log('✓ Write access by default, optional read-only access and scope-filtered API specification')
  const response = await api('v1/agent/skill.zip', { token: read })
  const archive = Buffer.from(await response.arrayBuffer())
  const hash = createHash('sha256').update(archive).digest('hex')
  assert.equal(downloaded.suggestedFilename(), 'ops-desk-' + hash + '.zip')
  assert.deepEqual(await readFile(await downloaded.path()), archive)
  assert.equal(response.headers.get('etag'), '"' + hash + '"')
  await api('v1/agent/skill.zip', { token, headers: { 'if-none-match': '"' + hash + '"' }, status: 304 })
  const file = join(temp, 'skill.zip')
  await writeFile(file, archive)
  await exec('unzip', ['-q', file, '-d', temp])
  const installed = join(temp, 'ops-desk')
  assert.match(await readFile(join(installed, 'SKILL.md'), 'utf8'), /## Meetings and attendees/)
  await writeFile(join(installed, 'origin.txt'), origin)
  const skillEnv = { ...env, OPS_DESK_TOKEN: read }
  delete skillEnv.OPS_DESK_URL
  delete skillEnv.OPS_DESK_AUTO_UPDATE
  const skill = async (...args) => {
    const { stdout } = await exec(process.execPath, [join(installed, 'scripts/api.mjs'), ...args], {
      env: skillEnv,
    })
    return JSON.parse(stdout)
  }
  // Simulate an older installation with an expired check. A normal call must update it.
  const statePath = join(installed, '.update-state.json')
  await writeFile(statePath, JSON.stringify({ origin, version: '0'.repeat(64), checkedAt: Date.now() - 15 * 60_000 }))
  await writeFile(join(installed, 'SKILL.md'), '# Previous version')
  await writeFile(join(installed, 'references/operations.md'), '# Previous examples')
  const readAgent = await skill('GET', '/agent')
  assert.equal(readAgent.member.id, me.member.id)
  assert.deepEqual(readAgent.scopes, ['read'])
  assert.equal(JSON.parse(await readFile(statePath, 'utf8')).version, hash)
  assert.equal(await readFile(join(installed, 'origin.txt'), 'utf8'), origin)
  for (const path of ['SKILL.md', 'references/operations.md', 'scripts/api.mjs', 'scripts/update.mjs']) {
    assert.deepEqual(await readFile(join(installed, path)), await readFile(join('skills/ops-desk', path)))
  }
  assert.equal((await skill('update')).status, 'current')
  skillEnv.OPS_DESK_TOKEN = token
  console.log('✓ Skill ZIP download, automatic update on GET /agent and manual check')

  await closeSettings()
  assert.equal(await button('New task').getAttribute('aria-keyshortcuts'), 'N')
  for (const [path, name] of [['/account', 'Account'], ['/agents', 'Agents']]) {
    await page.goto(origin + path)
    await settings.waitFor()
    assert.equal(await tab(name).getAttribute('aria-selected'), 'true')
    assert.equal(await settings.getByLabel(/Save this token/).count(), 0)
    await closeSettings()
  }
  console.log('✓ Sidebar, profile, persistent shortcuts and direct links to settings')

  await checkTwoMembers(browser, page, colleague, password)
  await link('Clients').click()
  await button('New client').waitFor()
  await page.evaluate(() => {
    const altGraph = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'n', modifierAltGraph: true })
    document.body.dispatchEvent(altGraph)
  })
  await page.keyboard.press('/')
  const search = field('Search')
  assert.equal(await search.evaluate(el => el === document.activeElement), true)
  await page.keyboard.press('n')
  assert.equal(await search.inputValue(), 'n')
  assert.equal(await page.getByRole('dialog').count(), 0)
  await search.fill('')
  await search.blur()
  await page.keyboard.press('n')
  await page.getByRole('dialog').getByLabel('Name', { exact: false }).fill('Example Studio')
  await page.keyboard.press('Control+Enter')
  await link('Example Studio').waitFor()
  console.log('✓ Partial keyboard events, AltGr, search, typing, creation and submission')
  const client = (await asAgent('clients?q=Studio')).items[0]
  const second = await asAgent('clients', 'POST', { name: 'Second client' }, 201)
  const contact = await asAgent('contacts', 'POST', { name: 'Jamie Example', client_id: client.id, email: 'jamie@example.test' }, 201)
  await asAgent('contacts', 'POST', { name: 'Duplicate', email: 'Jamie@example.test' }, 409)
  await asAgent('contacts/' + contact.id, 'PATCH', { version: contact.version, phone: '+12025550123' })
  await asAgent('clients/' + client.id, 'PATCH', { version: client.version, status: 'active' })
  await page.getByText('Active', { exact: true }).waitFor()
  await link('Tasks').click()
  await button('New task').waitFor()
  const input = join(temp, 'payload.json')
  await writeFile(input, JSON.stringify({
    title: 'Call Jamie', client_id: client.id, contact_id: contact.id, assignee_id: me.member.id, due_on: '2027-03-26',
  }))
  const task = await skill('POST', '/tasks', '--json', input)
  await link(task.title).waitFor()
  assert.equal(task.contact_name, contact.name)
  assert.equal(task.due_on, '2027-03-26')
  assert.equal((await asAgent('clients/' + client.id)).open_tasks, 1)
  await link(task.title).click()
  await page.getByText('Alex Example · Agent Assistant').waitFor()
  await page.getByText('Due Mar 26, 2027').waitFor()
  await button('Edit').click()
  await page.getByLabel('Description').fill('Local draft')
  const change = await asAgent('tasks/' + task.id, 'PATCH', { version: task.version, client_id: second.id })
  assert.equal((await asAgent('clients/' + client.id)).open_tasks, 0)
  assert.equal((await asAgent('clients/' + second.id)).open_tasks, 1)
  await button('Save').click()
  await page.getByText(/This record has changed/).waitFor()
  assert.equal(await page.getByLabel('Description').inputValue(), 'Local draft')
  await button('Cancel').click()
  assert.equal(change.version, 2)
  await asAgent('tasks/' + task.id, 'PATCH', { version: 2, unexpected: true }, 422)
  await asAgent('tasks/' + task.id, 'PATCH', { version: 2, client_id: randomUUID() }, 422)
  assert.equal((await asAgent('tasks/' + task.id + '/activity')).length, 2)
  console.log('✓ Linked records, filters, assignment, live updates and concurrent drafts')

  await link('Tasks').first().click()
  await button('Complete Call Jamie').click()
  await link('Call Jamie').waitFor({ state: 'hidden' })
  assert.equal((await asAgent('tasks/' + task.id)).status, 'done')
  assert.equal((await asAgent('tasks?status=pending')).total, 0)
  assert.equal((await asAgent('tasks?contact_id=' + contact.id)).total, 1)
  await page.setViewportSize({ width: 375, height: 800 })
  await profile.click()
  for (const name of ['Account', 'Team', 'Agents']) {
    await tab(name).click()
    await settings.getByRole('tabpanel', { name, exact: true }).waitFor()
    assert.ok(await settings.evaluate(el => [el, el.querySelector('[data-slot=body]')].every(node => node.scrollWidth <= node.clientWidth)))
  }
  await closeSettings()
  await link('Contacts').click()
  await link(contact.name).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await link('Tasks').click()
  await button('New task').click()
  await page.getByLabel('Title').fill('Mobile follow-up')
  await button('Create').click()
  await link('Mobile follow-up').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  assert.deepEqual(conflicts, ['/api/v1/tasks/' + task.id])
  assert.deepEqual(errors, [])
  console.log('✓ Task completion, activity and mobile Chromium')

  await testMeetings({ page, origin, api, read, asAgent, docs, readonly, skill, temp, me, client, task })
  assert.deepEqual(errors, [])
  await api('account/tokens/' + me.agent.id, { cookie, method: 'DELETE', body: {} })
  await api('v1/agent', { token, status: 401 })
  const reset = await invite('--reset')
  await post('auth/activate', { code: reset.split('#')[1], password: randomUUID() })
  await page.waitForURL('**/login')
  await api('v1/agent', { token: read, status: 401 })
  await api('auth/session', { cookie, status: 401 })
  await api('auth/login', { cookie, method: 'POST', body: { email, password }, status: 401 })
  await api('auth/logout', { cookie: other, method: 'POST', body: {} })
  await api('auth/session', { cookie: other, status: 401 })
  console.log('✓ Revocation, account recovery and sign-out')
}

let server, browser, created = false
try {
  await admin.connect()
  await admin.query('CREATE DATABASE ' + db)
  created = true
  await checkMigration(url.href)
  await node('scripts/migrate.mjs')
  await node('scripts/migrate.mjs')
  server = spawn(process.execPath, ['.output/server/index.mjs'], { env, stdio: 'inherit' })
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw new Error('Run pnpm build before running the test.')
    if (await fetch(origin + '/login').then(r => r.ok).catch(() => false)) break
    await delay(100)
  }
  browser = await chromium.launch()
  await scenario(browser)
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    const exited = once(server, 'exit')
    server.kill('SIGTERM')
    const timer = setTimeout(() => server.kill('SIGKILL'), 3500)
    await exited
    clearTimeout(timer)
  }
  if (created) await admin.query('DROP DATABASE ' + db + ' WITH (FORCE)')
  await admin.end()
  await rm(temp, { recursive: true, force: true })
}
