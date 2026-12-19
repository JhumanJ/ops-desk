import { z } from 'zod'

export const resources = ['clients', 'contacts', 'tasks', 'organizations'] as const
export type Resource = typeof resources[number]
export const states = {
  clients: ['prospect', 'active', 'archived'],
  organizations: ['active', 'archived', 'prospect'],
  contacts: ['active', 'archived'],
  tasks: ['open', 'in_progress', 'done'],
} as const

const name = z.string().trim().min(1).max(200)
const notes = z.string().max(12000)
const link = z.uuid().nullable()
const date = z.iso.date().refine(value => !value.startsWith('0000-')).nullable()
const version = z.int().positive().max(2147483647)
const common = { id: z.uuid(), version, updated_at: z.iso.datetime() }
const email = z.email().max(254)
const phone = z.string().trim().min(1).max(50)
const coordinates = {
  email: email.nullable(), phone: phone.nullable(),
  secondary_emails: z.array(email).max(20), secondary_phones: z.array(phone).max(20),
}
const client = z.strictObject({
  ...coordinates,
  name, status: z.enum(states.clients), website: z.httpUrl().max(1024).nullable(), notes,
})
const contact = z.strictObject({
  ...coordinates, name, status: z.enum(states.contacts), role: name.nullable(), organization_id: link, client_id: link, notes,
})
const task = z.strictObject({
  title: name, status: z.enum(states.tasks), description: notes, client_id: link, contact_id: link,
  assignee_id: link, due_on: date,
})

export const promotion = z.strictObject({ version })
export const creates = {
  organizations: client.partial().required({ name: true }),
  clients: client.partial().required({ name: true }),
  contacts: contact.partial().required({ name: true }),
  tasks: task.partial().required({ title: true }),
}
export const updates = {
  clients: client.partial().extend({ version }),
  organizations: client.partial().extend({ version }),
  contacts: contact.partial().extend({ version }),
  tasks: task.partial().extend({ version }),
}
export const records = {
  organizations: client.extend({ ...common, kind: z.literal('organizations'), is_client: z.boolean(), contact_count: z.int() }),
  clients: client.extend({ ...common, kind: z.literal('clients'), contact_count: z.int(), open_tasks: z.int() }),
  contacts: contact.extend({ ...common, kind: z.literal('contacts'), organization_name: name.nullable(), client_name: name.nullable() }),
  tasks: task.extend({
    ...common, kind: z.literal('tasks'),
    client_name: name.nullable(), contact_name: name.nullable(), assignee_name: name.nullable(),
  }),
}
const paging = {
  q: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
}
export const filters = {
  organizations: z.strictObject({ ...paging, status: z.enum(states.clients).optional(), is_client: z.enum(['true','false']).optional() }),
  clients: z.strictObject({ ...paging, status: z.enum(states.clients).optional() }),
  contacts: z.strictObject({ ...paging, organization_id: z.uuid().optional(), status: z.enum(states.contacts).optional(), client_id: z.uuid().optional() }),
  tasks: z.strictObject({
    ...paging, status: z.enum([...states.tasks, 'pending']).optional(), client_id: z.uuid().optional(),
    contact_id: z.uuid().optional(), assignee_id: z.uuid().optional(),
  }),
}
export const members = z.array(z.strictObject({ id: z.uuid(), name }))
export const activity = z.array(z.strictObject({
  version, author: name, agent: name.nullable(), fields: z.array(z.string()), created_at: z.iso.datetime(),
}))
export const defaultAgentWrite = true
export const agentInfo = z.strictObject({
  member: z.strictObject({ id: z.uuid(), name }),
  agent: z.strictObject({ id: z.uuid(), name }).nullable(),
  scopes: z.array(z.enum(['read', 'write'])), expires_at: z.iso.datetime(),
})
export type Entry = z.infer<typeof records[Resource]>
export type ResultPage = { items: Entry[], total: number }
export type Member = z.infer<typeof members>[number]
export type Changes = z.infer<typeof activity>
