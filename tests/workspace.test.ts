import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import contract from '../docs/openapi.json'
import { creates, filters, records, resources, updates } from '../shared/records'
import { affectsQuery } from '../app/utils/live-queries'
import { invalidation } from '../shared/live-events'

for (const kind of resources) {
  test(kind + ' exposes read, write and history with explicit scopes', () => {
    const paths = contract.paths
    expect(paths[`/${kind}`].get['x-agent-scope']).toBe('read')
    expect(paths[`/${kind}`].post['x-agent-scope']).toBe('write')
    expect(paths[`/${kind}/{id}`].get['x-agent-scope']).toBe('read')
    expect(paths[`/${kind}/{id}`].patch['x-agent-scope']).toBe('write')
    expect(paths[`/${kind}/{id}/activity`].get['x-agent-scope']).toBe('read')
  })

  test(kind + ' rejects unknown fields, missing identifiers and stale input shapes', () => {
    expect(creates[kind].safeParse({}).success).toBe(false)
    expect(creates[kind].safeParse({ [kind === 'tasks' ? 'title' : 'name']: 'Example', extra: 'unexpected' }).success).toBe(false)
    expect(updates[kind].safeParse({ status: 'active' }).success).toBe(false)
    expect(records[kind].safeParse({ version: 1 }).success).toBe(false)
    expect(filters[kind].safeParse({ limit: 101 }).success).toBe(false)
    expect(filters[kind].parse({ limit: '2' })).toEqual({ limit: 2, offset: 0 })
  })
}

test('calendar deadlines and optional relationships', () => {
  expect(creates.tasks.safeParse({ title: 'Call', due_on: '2027-02-29' }).success).toBe(false)
  expect(creates.tasks.parse({ title: ' Call ', due_on: '2028-02-29', contact_id: null }).title).toBe('Call')
  expect(updates.tasks.parse({ version: 3, client_id: null })).toEqual({ version: 3, client_id: null })
  expect(creates.contacts.safeParse({ name: 'Lou', email: 'unknown' }).success).toBe(false)
  expect(creates.clients.safeParse({ name: 'Studio', website: 'file:///notes' }).success).toBe(false)
})

test('invalidation refreshes both parents, all filtered pages, and the matching detail and activity', () => {
  const id = randomUUID()
  const oldClient = randomUUID()
  const client = randomUUID()
  const change = invalidation.parse({ resource: 'tasks', current: { id, clientId: client }, previous: { id, clientId: oldClient } })
  expect(affectsQuery(['tasks', { status: 'pending', offset: 30 }], change)).toBe(true)
  expect(affectsQuery(['tasks', id, 'activity'], change)).toBe(true)
  expect(affectsQuery(['clients', client], change)).toBe(true)
  expect(affectsQuery(['clients', oldClient], change)).toBe(true)
  expect(affectsQuery(['clients', randomUUID()], change)).toBe(false)
  expect(affectsQuery(['contacts', {}], change)).toBe(false)
  expect(invalidation.safeParse({ resource: 'tasks', current: { id, notes: 'private' } }).success).toBe(false)
})

test('related names are refreshed without polling', () => {
  for (const resource of ['contacts', 'clients', 'members'] as const) {
    expect(affectsQuery(['tasks', randomUUID()], { resource, current: { id: randomUUID() } })).toBe(true)
  }
})
