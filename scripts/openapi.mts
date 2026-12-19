import { readFile, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { commentInput, commentPatch, commentSchema, fileSchema, hitSchema, meetingDetail, meetingInput, meetingOptionsSchema,
  meetingPatchInput, meetingQuery, meetingSummary, searchQuery, versionInput } from '../shared/meetings.ts'
import { promotion, creates, updates, filters, records, resources, activity, members, agentInfo } from '../shared/records.ts'

const paths: Record<string, unknown> = {}
const schemas: Record<string, unknown> = {}
function schema(input: z.ZodType) {
  const { $schema, ...value } = z.toJSONSchema(input, { io: 'input' })
  return value
}
const ref = (name: string) => ({ $ref: '#/components/schemas/' + name })
const json = (data: unknown) => ({ 'application/json': { schema: data } })
const uuid = { in: 'path', name: 'id', required: true, schema: schema(z.uuid()) }
function operation(summary: string, data: unknown, options: {
  parameters?: unknown[], body?: string, created?: boolean, media?: string,
} = {}) {
  const status = options.created ? '201' : '200'
  return {
    summary,
    'x-agent-scope': options.body ? 'write' : 'read',
    ...(options.parameters && { parameters: options.parameters }),
    ...(options.body && { requestBody: { required: true, content: json(ref(options.body)) } }),
    responses: {
      [status]: { description: 'Success', content: options.media ? { [options.media]: { schema: data } } : json(data) },
      '401': { description: 'Credentials are missing, expired or revoked.' },
      '403': { description: 'Insufficient permissions.' },
      '404': { description: 'Resource not found.' },
      ...(options.body && { '409': { description: 'Stale version or email address already in use.' } }),
      '422': { description: 'Invalid input or related record.' },
    },
  }
}

schemas.Activity = schema(activity)
for (const kind of resources) {
  const base = '/' + kind
  const name = kind[0]!.toUpperCase() + kind.slice(1, -1)
  schemas[name] = schema(records[kind])
  schemas[name + 'Create'] = schema(creates[kind])
  schemas[name + 'Update'] = { ...schema(updates[kind]), minProperties: 2 }
  const parameters = Object.entries(schema(filters[kind]).properties ?? {}).map(([key, spec]) => ({
    name: key, in: 'query', required: false, schema: spec,
  }))
  const page = {
    type: 'object', additionalProperties: false, required: ['items','total'],
    properties: { items: { type: 'array', items: ref(name) }, total: { type: 'integer', minimum: 0 } },
  }
  paths[base] = {
    get: operation('List and search records. Includes all statuses by default.', page, { parameters }),
    post: operation('Create a record', ref(name), { body: name + 'Create', created: true }),
  }
  paths[base + '/{id}'] = {
    get: operation('Get a record', ref(name), { parameters: [uuid] }),
    patch: operation('Update only the supplied fields using the version you read', ref(name),
      { parameters: [uuid], body: name + 'Update' }),
  }
  paths[base + '/{id}/activity'] = {
    get: operation('Get the last 50 changes, newest first', ref('Activity'), { parameters: [uuid] }),
  }
}
const idOnly = schema(z.strictObject({ id: z.uuid() }))
const commentParams = [uuid, { ...uuid, name: 'commentId' }]
function params(input: z.ZodType) {
  return Object.entries(schema(input).properties ?? {}).map(([name,value]) => ({ name, in: 'query', schema: value }))
}
schemas.Promotion = schema(promotion)
schemas.Meeting = schema(meetingDetail)
schemas.MeetingCreate = schema(meetingInput)
schemas.MeetingUpdate = { ...schema(meetingPatchInput), minProperties: 2 }
schemas.Comment = schema(commentSchema)
schemas.CommentCreate = schema(commentInput)
schemas.CommentUpdate = schema(commentPatch)
schemas.Version = schema(versionInput)
schemas.File = schema(fileSchema)
paths['/organizations/{id}/client'] = {
  post: operation('Add an organization to clients while keeping its ID and history', ref('Client'),
    { parameters: [uuid], body: 'Promotion' }),
}
paths['/search'] = { get: operation('Search the workspace and get mention suggestions',schema(z.array(hitSchema)),
  { parameters: params(searchQuery) }) }
paths['/meetings'] = {
  get: operation('Search by title, notes or transcript. Both dates are inclusive.',
    schema(z.strictObject({ items: z.array(meetingSummary),total: z.int() })),{ parameters: params(meetingQuery) }),
  post: operation('Create an internal or external meeting. Include client IDs in organization_ids.',ref('Meeting'),
    { body: 'MeetingCreate', created: true }),
}
paths['/meetings/options'] = { get: operation('List available people, organizations, team members and tasks',schema(meetingOptionsSchema)) }
paths['/meetings/{id}'] = {
  get: operation('Get a meeting and its attachments',ref('Meeting'),{ parameters: [uuid] }),
  patch: operation('Update a meeting. Each supplied list replaces the corresponding links.',ref('Meeting'),
    { parameters: [uuid], body: 'MeetingUpdate' }),
  delete: operation('Delete a meeting and its comments and files',idOnly,{ parameters: [uuid],body: 'Version' }),
}
paths['/meetings/{id}/activity'] = { get: operation('Get meeting activity', ref('Activity'),{ parameters: [uuid] }) }
paths['/meetings/{id}/comments'] = {
  get: operation('List comments and replies',schema(z.array(commentSchema)),{ parameters: [uuid] }),
  post: operation('Post a comment or reply to a top-level comment using parent_id',ref('Comment'),
    { parameters: [uuid],body: 'CommentCreate',created: true }),
}
paths['/meetings/{id}/comments/{commentId}'] = {
  patch: operation('Edit your own comment',ref('Comment'),{ parameters: commentParams, body: 'CommentUpdate' }),
  delete: operation('Delete your own comment if it has no replies',idOnly,{ parameters: commentParams,body: 'Version' }),
}
const binary = { type: 'string',format: 'binary' }
const upload = operation('Upload a private file before attaching it, up to 100 MiB',ref('File'),{ created: true })
paths['/meetings/attachments'] = { post: {
  ...upload, 'x-agent-scope': 'write',
  requestBody: { required: true, content: { 'multipart/form-data': { schema: {
    type: 'object', required: ['file'], properties: { file: binary },additionalProperties: false,
  } } } },
  responses: { ...upload.responses, '413': { description: 'The file is empty or too large.' } },
} }
const file = operation('Download a file, inspect its metadata or stream media',binary,{ parameters: [
  uuid,{ name: 'mode', in: 'query', schema: { type: 'string',enum: ['metadata','media'] } },
  { name: 'Range',in: 'header',schema: { type: 'string' } },
] })
const media = { 'audio/*': { schema: binary }, 'video/*': { schema: binary } }
paths['/inline/attachments/{id}'] = { get: { ...file, responses: {
  ...file.responses,
  '200': { description: 'Original file, media or metadata',content: {
    ...json(ref('File')), ...media, 'application/octet-stream': { schema: binary },
  } },
  '206': { description: 'Media byte range',content: media },
  '415': { description: 'Unrecognized format.' },'416': { description: 'Invalid range.' },
} } }
paths['/members'] = { get: operation('List available assignees', schema(members)) }
paths['/agent'] = { get: operation('Verify agent identity, owner and scopes', schema(agentInfo)) }
paths['/openapi.json'] = { get: operation('Get the OpenAPI specification filtered by scope', { type: 'object' }) }
paths['/events'] = {
  get: operation('SSE stream. On reset, refetch active views. On invalidate, refresh records linked to current and previous.',
    { type: 'string' }, { media: 'text/event-stream' }),
}
const download = operation('Download the skill version identified by its SHA-256 digest', { type: 'string', format: 'binary' },
  { media: 'application/zip', parameters: [{ name: 'If-None-Match', in: 'header', schema: { type: 'string' } }] })
paths['/agent/skill.zip'] = { get: {
  ...download, responses: { ...download.responses, '304': { description: 'Skill unchanged.' } },
} }
const document = {
  openapi: '3.1.0', info: { title: 'Ops Desk', version: '1.1.0' },
  servers: [{ url: '/api/v1' }], security: [{ bearerAuth: [] }], paths,
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } }, schemas },
}
const target = new URL('../docs/openapi.json', import.meta.url)
const serialized = JSON.stringify(document, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (await readFile(target, 'utf8') !== serialized) throw new Error('OpenAPI specification is out of date. Run pnpm openapi.')
} else {
  await writeFile(target, serialized)
}
