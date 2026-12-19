import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import contract from '../docs/openapi.json'
import { affectsQuery } from '../app/utils/live-queries'
import { directoryChanges } from '../app/utils/directory-form'
import { invalidation } from '../shared/live-events'
import { meetingInput, meetingPatchInput, meetingQuery } from '../shared/meetings'

test('the published contract scopes every meeting and directory operation', () => {
  for (const [path, methods] of Object.entries(contract.paths)) {
    if (!/^\/(meetings|inline|search|organizations)/.test(path)) continue
    for (const [method, operation] of Object.entries(methods)) {
      expect(operation['x-agent-scope']).toBe(method === 'get' ? 'read' : 'write')
      if (method !== 'get') expect(operation).toHaveProperty('requestBody.required',true)
    }
  }
})

test('internal meetings need no client and rejected inputs never imply a date or a person', () => {
  const id = randomUUID()
  expect(meetingInput.parse({ title:'  Équipe ' })).toEqual({ title:'Équipe' })
  for (const change of [
    { title:' ' },{ occurred_on:'2027-02-29' },{ start_time:'25:00' },
    { contact_ids:[id,id.toUpperCase()] },{ organization_ids:[null] },{ duration_minutes:0 },
    { unknown:true },{ source_url:'file:///notes' },
  ]) expect(meetingInput.safeParse({title:'Point',...change}).success).toBe(false)
  expect(meetingPatchInput.safeParse({ notes:'test' }).success).toBe(false)
  expect(meetingQuery.safeParse({from:'2027-02-01',to:'2027-01-30'}).success).toBe(false)
})

test('editing notes keeps untouched relationship and attachment arrays out of the patch', () => {
  const before = { notes:'',contact_ids:[randomUUID()],attachment_ids:[randomUUID()] }
  expect(directoryChanges({ ...before,notes:'Décisions',contact_ids:[...before.contact_ids] },before)).toEqual({ notes:'Décisions' })
  expect(directoryChanges({ ...before,attachment_ids:[] },before)).toEqual({ attachment_ids:[] })
})

test('live meetings refresh both sides of a move, the current detail, comments and mentions', () => {
  const id = randomUUID()
  const previous = { id,clientId:randomUUID(),contactId:randomUUID() }
  const current = { id,clientId:randomUUID(),taskId:randomUUID(),memberId:randomUUID() }
  const change = invalidation.parse({ resource:'meetings',previous,current })
  for (const ref of [previous,current]) {
    expect(affectsQuery(['meetings','list',{organization_id:ref.clientId,limit:5}],change)).toBe(true)
  }
  for (const key of ['detail','comments']) {
    expect(affectsQuery(['meetings',key,id],change)).toBe(true)
    expect(affectsQuery(['meetings',key,randomUUID()],change)).toBe(false)
  }
  expect(affectsQuery(['search','meeting'],change)).toBe(true)
  expect(affectsQuery(['meetings','options'],change)).toBe(false)
  expect(affectsQuery(['clients',id],{ resource:'organizations',current })).toBe(true)
  expect(invalidation.safeParse({ resource:'meetings',current:{ id,transcript:'private' } }).success).toBe(false)
})
