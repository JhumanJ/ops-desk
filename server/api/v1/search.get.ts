import { searchQuery, type SearchHit } from '../../../shared/meetings'
import { listMeetings } from '../../domain/meetings'
import { list } from '../../domain/records'
import { requireActor } from '../../utils/auth'
import { pool } from '../../utils/db'
import { parse } from '../../utils/request'

export default defineEventHandler(async event => {
  await requireActor(event)
  const { q } = parse(searchQuery,getQuery(event))
  const params = { q,limit: 8,offset: 0 }
  const [contacts, organizations, tasks, meetings, members] = await Promise.all([
    list('contacts',params), list('organizations',params), list('tasks',params), listMeetings(params),
    pool.query("SELECT id,name FROM members WHERE strpos(lower(name),lower($1))>0 ORDER BY name,id LIMIT 8",[q]),
  ])
  const hits: SearchHit[] = []
  for (const entry of [...contacts.items,...organizations.items,...tasks.items]) {
    const kind = entry.kind === 'organizations' && entry.is_client ? 'clients' : entry.kind
    hits.push({ kind, id: entry.id, label: entry.kind === 'tasks' ? entry.title : entry.name,
      context: entry.kind === 'contacts' ? entry.organization_name ?? entry.email
        : entry.kind === 'tasks' ? entry.client_name : entry.website })
  }
  for (const row of meetings.items) hits.push({ kind: 'meetings', id: row.id, label: row.title, context: row.occurred_on })
  for (const row of members.rows) hits.push({ kind: 'members', id: row.id, label: row.name, context: null })
  return hits.sort((a,b) => Number(b.label.toLowerCase().startsWith(q.toLowerCase())) - Number(a.label.toLowerCase().startsWith(q.toLowerCase())))
})
