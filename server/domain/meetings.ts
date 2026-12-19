import type { Pool, PoolClient } from 'pg'
import type { MeetingDetail, MeetingOptions, MeetingPatch, MeetingQuery, MeetingSummary } from '../../shared/meetings'
import type { Actor } from '../utils/auth'
import { pool, transaction } from '../utils/db'
import { failure } from '../utils/request'
import { attachFiles, linkedFiles } from './meeting-files'
import { audit } from './records'

const references = {
  organizations: {
    key: 'organization_id', table: 'meeting_all_organizations',
    select: `SELECT id,name,CASE WHEN is_client THEN id END AS client_id,
      CASE WHEN is_client THEN 'Client' ELSE website END AS description FROM organizations`,
  },
  contacts: {
    key: 'contact_id', table: 'meeting_contacts',
    linked: `SELECT p.id,p.name,l.organization_id,CASE WHEN o.is_client THEN o.id END AS client_id,
      nullif(concat_ws(' · ',o.name,p.email),'') AS description FROM contacts p LEFT JOIN organizations o ON o.id=l.organization_id`,
    select: `SELECT p.id,p.name,p.organization_id,CASE WHEN o.is_client THEN o.id END AS client_id,
      nullif(concat_ws(' · ',o.name,p.email),'') AS description FROM contacts p LEFT JOIN organizations o ON o.id=p.organization_id`,
  },
  participants: { key: 'participant_id', table: 'meeting_participants', select: 'SELECT id,name FROM members' },
  tasks: { key: 'task_id', table: 'meeting_tasks',
    linked: 'SELECT t.id,t.title AS name,l.organization_id AS client_id,c.name AS description FROM tasks t LEFT JOIN clients c ON c.id=l.organization_id',
    select: 'SELECT t.id,t.title AS name,t.client_id,c.name AS description FROM tasks t LEFT JOIN clients c ON c.id=t.client_id' },
} as const

const optionFields = Object.entries(references).map(([field, ref]) => `
  (SELECT coalesce(json_agg(r ORDER BY lower(r.name), r.id), '[]'::json)
   FROM (${ref.select}) r) AS ${field}
`).join(',')

export async function meetingOptions() {
  const { rows } = await pool.query<MeetingOptions>('SELECT ' + optionFields)
  return rows[0]!
}

const linkedFields = Object.entries(references).map(([field, ref]) => `
  (SELECT coalesce(json_agg(r ORDER BY l.position, r.id), '[]'::json)
   FROM ${ref.table} l JOIN LATERAL (${'linked' in ref ? ref.linked : ref.select}) r ON r.id=l.${ref.key} WHERE l.meeting_id=m.id) AS ${field}
`).join(',')

const summary = `
  m.id, m.version, m.title, m.kind, to_char(m.occurred_on,'YYYY-MM-DD') AS occurred_on, to_char(m.start_time,'HH24:MI') AS start_time, m.duration_minutes,
  m.author_id, u.name AS author_name, m.created_at, m.updated_at,
  left(m.notes, 500) AS excerpt, (octet_length(m.transcript)>0 OR EXISTS (SELECT FROM meeting_files f WHERE f.meeting_id=m.id AND f.comment_id IS NULL
      AND f.name ~* '[.](vtt|srt)$|(transcri(pt|be)|subtitles?).*([.]json|[.]txt)$' AND f.name !~* 'meta[ _-]?data.*[.]json$')) AS has_transcript, ${linkedFields}`
const orderBy = 'occurred_on DESC NULLS LAST, start_time DESC NULLS LAST, created_at DESC, id DESC'

export async function listMeetings(query: MeetingQuery) {
  const values: unknown[] = []
  function bind(value: unknown) {
    return '$' + values.push(value)
  }
  const filters = []
  if (query.q) {
    const term = bind(query.q)
    filters.push(`(strpos(lower(concat_ws(' ',m.title,m.notes,m.transcript)),lower(${term}))>0
      OR EXISTS (SELECT FROM meeting_files f WHERE f.meeting_id=m.id AND f.comment_id IS NULL
        AND strpos(lower(f.search_text),lower(${term}))>0))`)
  }
  if (query.kind) filters.push(`m.kind=${bind(query.kind)}`)
  if (query.from) filters.push(`m.occurred_on>=${bind(query.from)}`)
  if (query.to) filters.push(`m.occurred_on<=${bind(query.to)}`)
  for (const { table, key } of Object.values(references)) {
    if (query[key]) filters.push(`EXISTS (SELECT FROM ${table} WHERE meeting_id=m.id AND ${key}=${bind(query[key])})`)
  }
  if (query.client_id) filters.push(`EXISTS (SELECT FROM meeting_all_organizations o JOIN clients c ON c.id=o.organization_id
    WHERE o.meeting_id=m.id AND c.id=${bind(query.client_id)})`)

  // Page identifiers before loading the potentially large records. Keep totals
  // and results in the same snapshot, including pages beyond the last item.
  const { rows } = await pool.query<{ items: MeetingSummary[], total: number }>(`
    WITH matches AS (
      SELECT m.id, m.occurred_on, m.start_time, m.created_at FROM meetings m
      ${filters.length ? 'WHERE ' + filters.join(' AND ') : ''}
    ), page AS (
      SELECT id FROM matches ORDER BY ${orderBy} LIMIT ${bind(query.limit)} OFFSET ${bind(query.offset)}
    ), items AS (
      SELECT ${summary} FROM page p JOIN meetings m ON m.id=p.id LEFT JOIN members u ON u.id=m.author_id
    )
    SELECT (SELECT count(*)::int FROM matches) AS total,
      coalesce(json_agg(items ORDER BY ${orderBy}), '[]'::json) AS items FROM items
  `, values)
  const page = rows[0]!
  for (const item of page.items) item.excerpt = item.excerpt.replace(/\s+/g, ' ').trim()
  return page
}


export async function readMeeting(id: string, db: Pool | PoolClient = pool): Promise<MeetingDetail> {
  const { rows } = await db.query(`SELECT ${summary},m.notes,m.transcript,m.source_url,
    ARRAY(SELECT organization_id FROM meeting_organizations WHERE meeting_id=m.id ORDER BY position) AS organization_ids,
    ${linkedFiles('m')} AS attachments
    FROM meetings m JOIN members u ON u.id=m.author_id WHERE m.id=$1`, [id])
  const row = rows[0]
  if (!row) failure(404, 'Meeting not found.')
  return { ...row, attachment_ids: row.attachments.map((file: { id: string }) => file.id) }
}

// Each link set has an independent replacement contract. Only a *new* link
// captures the current organization. Reordering an old link keeps its snapshot.
const links = {
  organization_ids: { target: 'organizations', table: 'meeting_organizations', key: 'organization_id', label: 'organization' },
  contact_ids: { target: 'contacts', table: 'meeting_contacts', key: 'contact_id', org: 'organization_id', label: 'person' },
  task_ids: { target: 'tasks', table: 'meeting_tasks', key: 'task_id', org: 'client_id', label: 'task' },
  participant_ids: { target: 'members', table: 'meeting_participants', key: 'participant_id', label: 'participant' },
} as const

async function replaceLinks(db: PoolClient, id: string, data: Partial<MeetingPatch>) {
  for (const field of Object.keys(links) as (keyof typeof links)[]) {
    const ids = data[field]
    if (ids === undefined) continue
    const ref = links[field]
    const { key, table } = ref
    await db.query(`DELETE FROM ${table} WHERE meeting_id=$1 AND NOT (${key}=ANY($2::uuid[]))`, [id, ids])
    if (!ids.length) continue

    const result = await db.query(`
      WITH targets AS (
        SELECT id ${'org' in ref ? ', ' + ref.org + ' AS organization_id' : ''} FROM ${ref.target}
        WHERE id=ANY($2::uuid[]) ORDER BY id FOR SHARE
      )
      INSERT INTO ${table} (meeting_id, ${key}, position ${'org' in ref ? ', organization_id' : ''})
      SELECT $1, t.id, requested.position ${'org' in ref ? ', t.organization_id' : ''}
      FROM unnest($2::uuid[]) WITH ORDINALITY AS requested(id, position) JOIN targets t ON t.id=requested.id
      ON CONFLICT (meeting_id, ${key}) DO UPDATE SET position=excluded.position
    `, [id, ids])
    if (result.rowCount !== ids.length) failure(422, `The linked record is unavailable or invalid (${ref.label}).`)
  }
}


const editable = ['title', 'occurred_on', 'start_time', 'duration_minutes', 'kind', 'notes', 'transcript', 'source_url'] as const
export async function saveMeeting(actor: Actor, data: Partial<MeetingPatch>, id?: string) {
  const fields = Object.keys(data).filter(key => key !== 'version')
  if (!fields.length) failure(422, 'Provide at least one change.')
  return transaction(async db => {
    const keys = editable.filter(key => data[key] !== undefined)
    const args: unknown[] = keys.map(key => data[key])
    const bind = (v: unknown) => '$' + args.push(v)
    const sql = id
      ? `UPDATE meetings SET ${keys.map((key,i) => key+'=$'+(i+1)+',').join('')}
        version=version+1,updated_at=now() WHERE id=${bind(id)} AND version=${bind(data.version)}`
      : `INSERT INTO meetings (author_id,${keys.join(',')}) VALUES (${bind(actor.id)},${keys.map((_,i) => '$'+(i+1)).join(',')})`
    const { rows } = await db.query(sql+' RETURNING id,version', args)
    if (!rows.length) {
      await readMeeting(id!,db)
      failure(409, 'The meeting has changed. Your draft is still available.')
    }
    const saved = rows[0]
    await replaceLinks(db,saved.id,data)
    await attachFiles(db,actor,saved.id,data.attachment_ids)
    await audit(db,actor,'meetings',saved.id,saved.version,fields)
    return readMeeting(saved.id,db)
  })
}

export async function deleteMeeting(actor: Actor, id: string, version: number) {
  return transaction(async db => {
    const result = await db.query('DELETE FROM meetings WHERE id=$1 AND version=$2', [id,version])
    if (!result.rowCount) {
      await readMeeting(id,db)
      failure(409, 'The meeting has changed. Review the latest version.')
    }
    await audit(db,actor,'meetings',id,version+1,['deleted'])
    return { id }
  })
}
