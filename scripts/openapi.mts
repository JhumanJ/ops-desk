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
      [status]: { description: 'Succès', content: options.media ? { [options.media]: { schema: data } } : json(data) },
      '401': { description: 'Accès absent, expiré ou révoqué.' },
      '403': { description: 'Portée insuffisante.' },
      '404': { description: 'Ressource introuvable.' },
      ...(options.body && { '409': { description: 'Version périmée ou adresse déjà utilisée.' } }),
      '422': { description: 'Entrée ou rattachement invalide.' },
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
    get: operation('Lister et rechercher. Sans filtre, tous les statuts sont inclus.', page, { parameters }),
    post: operation('Créer une fiche', ref(name), { body: name + 'Create', created: true }),
  }
  paths[base + '/{id}'] = {
    get: operation('Consulter une fiche', ref(name), { parameters: [uuid] }),
    patch: operation('Modifier les seuls champs fournis avec la version lue', ref(name),
      { parameters: [uuid], body: name + 'Update' }),
  }
  paths[base + '/{id}/activity'] = {
    get: operation('Lire les 50 dernières modifications, de la plus récente à la plus ancienne', ref('Activity'), { parameters: [uuid] }),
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
  post: operation('Ajouter une organisation aux clients avec le même identifiant et son historique', ref('Client'),
    { parameters: [uuid], body: 'Promotion' }),
}
paths['/search'] = { get: operation('Recherche globale et suggestions pour les mentions',schema(z.array(hitSchema)),
  { parameters: params(searchQuery) }) }
paths['/meetings'] = {
  get: operation('Chercher par titre, compte rendu ou transcription. Les bornes de dates sont incluses.',
    schema(z.strictObject({ items: z.array(meetingSummary),total: z.int() })),{ parameters: params(meetingQuery) }),
  post: operation('Créer un meeting, même interne. Les clients figurent dans organization_ids.',ref('Meeting'),
    { body: 'MeetingCreate', created: true }),
}
paths['/meetings/options'] = { get: operation('Personnes, organisations, membres et tâches disponibles',schema(meetingOptionsSchema)) }
paths['/meetings/{id}'] = {
  get: operation('Lire le meeting et ses pièces jointes',ref('Meeting'),{ parameters: [uuid] }),
  patch: operation('Modifier un meeting. Chaque liste fournie remplace les liens correspondants.',ref('Meeting'),
    { parameters: [uuid], body: 'MeetingUpdate' }),
  delete: operation('Supprimer le meeting avec ses commentaires et fichiers',idOnly,{ parameters: [uuid],body: 'Version' }),
}
paths['/meetings/{id}/activity'] = { get: operation('Historique du meeting', ref('Activity'),{ parameters: [uuid] }) }
paths['/meetings/{id}/comments'] = {
  get: operation('Lister les commentaires et réponses',schema(z.array(commentSchema)),{ parameters: [uuid] }),
  post: operation('Commenter ou répondre au commentaire racine parent_id',ref('Comment'),
    { parameters: [uuid],body: 'CommentCreate',created: true }),
}
paths['/meetings/{id}/comments/{commentId}'] = {
  patch: operation('Modifier son propre commentaire',ref('Comment'),{ parameters: commentParams, body: 'CommentUpdate' }),
  delete: operation('Supprimer son propre commentaire sans réponses',idOnly,{ parameters: commentParams,body: 'Version' }),
}
const binary = { type: 'string',format: 'binary' }
const upload = operation('Déposer un fichier privé avant rattachement, 100 Mio maximum',ref('File'),{ created: true })
paths['/meetings/attachments'] = { post: {
  ...upload, 'x-agent-scope': 'write',
  requestBody: { required: true, content: { 'multipart/form-data': { schema: {
    type: 'object', required: ['file'], properties: { file: binary },additionalProperties: false,
  } } } },
  responses: { ...upload.responses, '413': { description: 'Fichier vide ou trop volumineux.' } },
} }
const file = operation('Télécharger le fichier, lire ses métadonnées ou lire un média',binary,{ parameters: [
  uuid,{ name: 'mode', in: 'query', schema: { type: 'string',enum: ['metadata','media'] } },
  { name: 'Range',in: 'header',schema: { type: 'string' } },
] })
const media = { 'audio/*': { schema: binary }, 'video/*': { schema: binary } }
paths['/inline/attachments/{id}'] = { get: { ...file, responses: {
  ...file.responses,
  '200': { description: 'Original, média ou métadonnées',content: {
    ...json(ref('File')), ...media, 'application/octet-stream': { schema: binary },
  } },
  '206': { description: 'Plage du média',content: media },
  '415': { description: 'Format non reconnu.' },'416': { description: 'Plage invalide.' },
} } }
paths['/members'] = { get: operation('Lister les responsables possibles', schema(members)) }
paths['/agent'] = { get: operation('Vérifier identité, propriétaire et portées', schema(agentInfo)) }
paths['/openapi.json'] = { get: operation('Lire le contrat filtré par portée', { type: 'object' }) }
paths['/events'] = {
  get: operation('Flux SSE. Sur reset tout relire. Sur invalidate relire les fiches liées à current et previous.',
    { type: 'string' }, { media: 'text/event-stream' }),
}
const download = operation('Télécharger le skill versionné par empreinte SHA-256', { type: 'string', format: 'binary' },
  { media: 'application/zip', parameters: [{ name: 'If-None-Match', in: 'header', schema: { type: 'string' } }] })
paths['/agent/skill.zip'] = { get: {
  ...download, responses: { ...download.responses, '304': { description: 'Skill inchangé.' } },
} }
const document = {
  openapi: '3.1.0', info: { title: 'Ops Desk', version: '1.1.0' },
  servers: [{ url: '/api/v1' }], security: [{ bearerAuth: [] }], paths,
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } }, schemas },
}
const target = new URL('../docs/openapi.json', import.meta.url)
const serialized = JSON.stringify(document, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (await readFile(target, 'utf8') !== serialized) throw new Error('Contrat obsolète. Exécuter pnpm openapi.')
} else {
  await writeFile(target, serialized)
}
