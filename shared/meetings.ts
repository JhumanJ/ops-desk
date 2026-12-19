import { z } from 'zod'

export const meetingKinds = ['meeting', 'call', 'update', 'other'] as const
export type MeetingKind = typeof meetingKinds[number]
export const meetingKindLabels: Record<MeetingKind, string> = {
  meeting: 'Réunion',
  call: 'Appel',
  update: 'Point de suivi',
  other: 'Autre',
}

export const meetingNotesMaxLength = 2_000_000
export const meetingTranscriptMaxLength = 5_000_000
const date = z.iso.date().refine(value => !value.startsWith('0000-'), 'Année invalide.')
const ids = (item: z.ZodType<string> = z.uuid().toLowerCase()) => z.array(item).max(500)
  .refine(values => new Set(values).size === values.length, 'Chaque lien doit être unique.').optional()

export const meetingInput = z.strictObject({
  title: z.string().trim().min(1, 'Renseignez un titre.').max(500),
  occurred_on: date.nullable().optional(),
  start_time: z.iso.time({ precision: -1 }).nullable().optional(),
  duration_minutes: z.number().int().min(1).max(10_080).nullable().optional(),
  kind: z.enum(meetingKinds).optional(),
  notes: z.string().max(meetingNotesMaxLength).optional(),
  transcript: z.string().max(meetingTranscriptMaxLength).optional(),
  organization_ids: ids(),
  contact_ids: ids(),
  participant_ids: ids(),
  task_ids: ids(),
  attachment_ids: ids(),
  source_url: z.url({ protocol: /^https$/ }).max(2048).refine(value => {
    const url = URL.parse(value)
    return url && !url.username && !url.password
  }, 'Le lien source doit utiliser HTTPS sans identifiants.').nullable().optional(),
})

export const versionInput = z.strictObject({ version: z.int().positive() })
export const meetingPatchInput = meetingInput.partial().extend(versionInput.shape)
export type MeetingInput = z.infer<typeof meetingInput>
export type MeetingPatch = z.infer<typeof meetingPatchInput>

export const meetingQuery = z.strictObject({
  q: z.string().trim().max(200).optional(),
  from: date.optional(),
  to: date.optional(),
  kind: z.enum(meetingKinds).optional(),
  organization_id: z.uuid().optional(),
  client_id: z.uuid().optional(),
  contact_id: z.uuid().optional(),
  participant_id: z.uuid().optional(),
  task_id: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
}).refine(value => !value.from || !value.to || value.from <= value.to, {
  path: ['to'], message: 'La fin de la période doit être égale ou postérieure au début.',
})
export type MeetingQuery = z.infer<typeof meetingQuery>


export const fileSchema = z.strictObject({
  id: z.uuid(), name: z.string(), content_type: z.string(), size_bytes: z.int(), url: z.string(),
})
const refSchema = z.strictObject({
  id: z.uuid(), name: z.string(), description: z.string().nullable().optional(),
  client_id: z.uuid().nullable().optional(), organization_id: z.uuid().nullable().optional(),
})
export const meetingOptionsSchema = z.strictObject({
  organizations: z.array(refSchema), contacts: z.array(refSchema),
  participants: z.array(refSchema), tasks: z.array(refSchema),
})
const timestamp = z.iso.datetime({ offset: true })
export const meetingSummary = meetingOptionsSchema.extend({
  id: z.uuid(), version: z.int(), title: z.string(), kind: z.enum(meetingKinds),
  occurred_on: date.nullable(), start_time: z.string().nullable(), duration_minutes: z.int().nullable(),
  excerpt: z.string(), has_transcript: z.boolean(), author_id: z.uuid(), author_name: z.string(),
  created_at: timestamp, updated_at: timestamp,
})
export const meetingDetail = meetingSummary.extend({
  notes: z.string(), transcript: z.string(), source_url: z.string().nullable(),
  organization_ids: z.array(z.uuid()), attachment_ids: z.array(z.uuid()), attachments: z.array(fileSchema),
})
export const commentInput = z.strictObject({
  body: z.string().trim().max(20000), parent_id: z.uuid().optional(), attachment_ids: ids(),
})
export const commentPatch = commentInput.omit({ parent_id: true }).extend(versionInput.shape)
export const commentSchema = z.strictObject({
  id: z.uuid(), meeting_id: z.uuid(), parent_id: z.uuid().nullable(), body: z.string(), author_id: z.uuid(),
  author: z.string(), agent_id: z.uuid().nullable(), agent: z.string().nullable(), version: z.int(),
  created_at: timestamp, updated_at: timestamp, attachments: z.array(fileSchema),
})
export const searchQuery = z.strictObject({ q: z.string().trim().max(200).default('') })
export const hitSchema = z.strictObject({
  kind: z.enum(['contacts','organizations','clients','tasks','members','meetings']),
  id: z.uuid(), label: z.string(), context: z.string().nullable(),
})
export type SearchHit = z.infer<typeof hitSchema>
export type MeetingComment = z.infer<typeof commentSchema>
export type MeetingRef = z.infer<typeof refSchema>
export type MeetingOptions = z.infer<typeof meetingOptionsSchema>
export type MeetingSummary = z.infer<typeof meetingSummary>
export type MeetingDetail = z.infer<typeof meetingDetail>
