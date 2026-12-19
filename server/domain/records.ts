import type { Pool, PoolClient } from 'pg'
import { promotion, creates, filters, records, updates, type Resource } from '../../shared/records'
import { pool, transaction } from '../utils/db'
import type { Actor } from '../utils/auth'
import { failure, parse } from '../utils/request'

// Only statically declared identifiers are interpolated. All values use pg parameters.
const coordinates = 'r.email,r.phone,r.secondary_emails,r.secondary_phones'
const directorySearch = `r.name,r.notes,r.email,r.phone,array_to_string(r.secondary_emails,' '),array_to_string(r.secondary_phones,' ')`
const projections = {
  organizations: {
    fields: `r.name,r.website,r.notes,${coordinates},r.is_client,
      (SELECT count(*)::int FROM contacts WHERE organization_id=r.id) AS contact_count`,
    joins: '', search: directorySearch + ',r.website', order: 'lower(r.name)',
  },
  clients: {
    fields: `r.name,r.website,r.notes,${coordinates},
      (SELECT count(*)::int FROM contacts WHERE organization_id=r.id) AS contact_count,
      (SELECT count(*)::int FROM tasks WHERE client_id=r.id AND status<>'done') AS open_tasks`,
    joins: '', search: directorySearch + ',r.website', order: 'lower(r.name)',
  },
  contacts: {
    fields: `r.name,${coordinates},r.role,r.notes,r.organization_id,c.name AS organization_name,
        CASE WHEN c.is_client THEN c.id END AS client_id,CASE WHEN c.is_client THEN c.name END AS client_name`,
    joins: 'LEFT JOIN organizations c ON c.id=r.organization_id',
    search: directorySearch + ',r.role,c.name', order: 'lower(r.name)',
  },
  tasks: {
    fields: `r.title,r.description,r.client_id,r.contact_id,r.assignee_id,to_char(r.due_on,'YYYY-MM-DD') AS due_on,
      c.name AS client_name,p.name AS contact_name,m.name AS assignee_name`,
    joins: `LEFT JOIN clients c ON c.id=r.client_id LEFT JOIN contacts p ON p.id=r.contact_id
      LEFT JOIN members m ON m.id=r.assignee_id`,
    search: 'r.title,r.description,c.name,p.name,m.name',
    order: "(r.status='done'),r.due_on ASC NULLS LAST,r.updated_at DESC",
  },
}

function select(kind: Resource) {
  const view = projections[kind]
  return `SELECT '${kind}' AS kind,r.id,r.status,r.version,r.updated_at,${view.fields}
    FROM ${kind} r ${view.joins}`
}

function serialize(kind: Resource, row: Record<string, unknown> & { updated_at: Date }) {
  return records[kind].parse({ ...row, updated_at: row.updated_at.toISOString() })
}

export async function list(kind: Resource, query: unknown) {
  const { q, status, limit, offset, ...links } = parse(filters[kind], query)
  const args: unknown[] = []
  const bind = (value: unknown) => '$' + args.push(value)
  const conditions: string[] = []
  const view = projections[kind]
  if (q) conditions.push(`strpos(lower(concat_ws(' ',${view.search})),lower(${bind(q)}))>0`)
  if (status === 'pending') conditions.push("r.status<>'done'")
  else if (status) conditions.push(`r.status=${bind(status)}`)
  for (const [field, value] of Object.entries(links)) {
    if (kind === 'contacts' && field === 'client_id') conditions.push(`c.is_client AND c.id=${bind(value)}`)
    else conditions.push(`r.${field}=${bind(value)}`)
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''
  const total = await pool.query(`SELECT count(*)::int AS n FROM ${kind} r ${view.joins} ${where}`, args)
  const result = await pool.query(`${select(kind)} ${where} ORDER BY ${view.order},r.id
    LIMIT ${bind(limit)} OFFSET ${bind(offset)}`, args)
  return { items: result.rows.map(row => serialize(kind, row)), total: total.rows[0].n as number }
}

export async function detail(kind: Resource, id: string, db: Pool | PoolClient = pool) {
  const { rows } = await db.query(`${select(kind)} WHERE r.id=$1`, [id])
  if (!rows.length) failure(404, 'Fiche introuvable.')
  return serialize(kind, rows[0])
}

export async function history(kind: Resource | 'meetings', id: string) {
  if (kind === 'meetings') {
    if (!(await pool.query('SELECT FROM meetings WHERE id=$1', [id])).rowCount) failure(404, 'Meeting introuvable.')
  } else await detail(kind, id)
  const { rows } = await pool.query(`
    SELECT a.version,a.fields,a.created_at,m.name AS author,t.name AS agent
    FROM activity a JOIN members m ON m.id=a.member_id LEFT JOIN agent_tokens t ON t.id=a.agent_id
    WHERE a.resource=$1 AND a.record_id=$2 ORDER BY a.version DESC LIMIT 50`, [kind === 'clients' ? 'organizations' : kind, id])
  return rows
}

export async function audit(db: PoolClient, actor: Actor, kind: Resource | 'meetings', id: string, version: number, fields: string[]) {
  await db.query(`INSERT INTO activity(resource,record_id,version,member_id,agent_id,fields)
    VALUES ($1,$2,$3,$4,$5,$6)`, [kind === 'clients' ? 'organizations' : kind, id, version, actor.id, actor.agent_id, fields])
}

export async function promote(actor: Actor, id: string, input: unknown) {
  const { version } = parse(promotion, input)
  return transaction(async db => {
    const { rows } = await db.query(`UPDATE organizations SET is_client=true,status='active',version=version+1,updated_at=now()
      WHERE id=$1 AND NOT is_client AND version=$2 RETURNING version`, [id, version])
    if (!rows.length) {
      await detail('organizations', id, db)
      failure(409, 'Organisation déjà cliente ou modifiée. Rechargez la fiche.')
    }
    await audit(db, actor, 'organizations', id, rows[0].version, ['is_client', 'status'])
    return detail('clients', id, db)
  })
}

export async function save(actor: Actor, kind: Resource, input: unknown, id?: string) {
  const data = (id ? parse(updates[kind], input) : parse(creates[kind], input)) as Record<string, unknown>
  const fields = Object.keys(data).filter(key => key !== 'version')
  if (!fields.length) failure(422, 'Indiquez au moins un champ à modifier.')
  try {
    return await transaction(async db => {
      if (kind === 'contacts' && 'client_id' in data) {
        if ('organization_id' in data && data.client_id !== data.organization_id) failure(422, 'Rattachements incompatibles.')
        if (data.client_id) await detail('clients', String(data.client_id), db)
        data.organization_id = data.client_id
        delete data.client_id
      }
      if (!id && kind === 'clients') data.is_client = true
      if (!id && kind === 'organizations') data.status ??= 'active'
      if (kind !== 'tasks') {
        const previous = id ? await detail(kind, id, db) : undefined
        for (const [main, extra] of [['email','secondary_emails'],['phone','secondary_phones']] as const) {
          if (!(main in data || extra in data)) continue
          const old = previous && previous.kind !== 'tasks' ? previous : undefined
          const primary = main in data ? data[main] : old?.[main]
          const others = [...(data[extra] as string[] ?? old?.[extra] ?? [])]
          const values = [primary, ...others].filter(Boolean).map(v => String(v).toLowerCase())
          if (values.length !== new Set(values).size) failure(422, 'Coordonnée en double.')
          if (!primary && others.length) {
            data[main] = others.shift()
            data[extra] = others
          }
        }
      }
      const columns = Object.keys(data).filter(key => key !== 'version')
      const params = columns.map(key => data[key])
      const bind = (value: unknown) => '$' + params.push(value)
      const placeholders = columns.map((_, i) => '$' + (i + 1))
      const sets = columns.map((field, i) => field + '=' + placeholders[i])
      const sql = id
        ? `UPDATE ${kind} SET ${sets.join(',')},version=version+1,updated_at=now()
           WHERE id=${bind(id)} AND version=${bind(data.version)}`
        : `INSERT INTO ${kind} (${columns.join(',')}) VALUES (${placeholders.join(',')})`
      const { rows } = await db.query(sql + ' RETURNING id,version', params)
      if (!rows.length) {
        await detail(kind, id!, db)
        failure(409, 'Cette fiche a changé. Rechargez-la avant de reprendre vos modifications.')
      }
      const saved = rows[0]
      await audit(db, actor, kind, saved.id, saved.version, fields)
      return detail(kind, saved.id, db)
    })
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === '23503') failure(422, 'Le rattachement indiqué est introuvable.')
    if (code === '23505') failure(409, 'Un contact utilise déjà cette adresse e-mail.')
    throw error
  }
}
