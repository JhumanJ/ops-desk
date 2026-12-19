import type { Pool, PoolClient } from 'pg'
import type { Actor } from '../utils/auth'
import { failure } from '../utils/request'
import { pool, transaction } from '../utils/db'
import { attachFiles, linkedFiles } from './meeting-files'
import type { MeetingComment } from '../../shared/meetings'

export async function comments(meeting: string, db: Pool | PoolClient = pool, id?: string) {
  const { rows } = await db.query<MeetingComment>(`SELECT c.*,m.name AS author,t.name AS agent,${linkedFiles('c')} AS attachments
    FROM meeting_comments c JOIN members m ON m.id=c.author_id LEFT JOIN agent_tokens t ON t.id=c.agent_id
    WHERE c.meeting_id=$1 AND ($2::uuid IS NULL OR c.id=$2) ORDER BY c.created_at,c.id`, [meeting,id])
  if (!rows.length && !(await db.query('SELECT FROM meetings WHERE id=$1', [meeting])).rowCount) failure(404, 'Meeting not found.')
  return rows
}

type Change = { version?: number, parent_id?: string, body?: string, attachment_ids?: string[] }

export async function changeComment(actor: Actor, meeting: string, data: Change, id?: string) {
  return transaction(async db => {
    if (!(await db.query('SELECT FROM meetings WHERE id=$1 FOR UPDATE', [meeting])).rowCount) failure(404, 'Meeting not found.')
    if (id) {
      const [old] = await comments(meeting,db,id)
      if (!old) failure(404, 'Comment not found.')
      if (old.author_id !== actor.id || old.agent_id !== actor.agent_id) failure(403, 'Only the author can edit this comment.')
      if (old.version !== data.version) failure(409, 'Someone else has updated this comment.')
      if (data.body === undefined) {
        if ((await db.query('SELECT FROM meeting_comments WHERE parent_id=$1', [id])).rowCount) {
          failure(409, 'This comment has replies.')
        }
        await db.query('DELETE FROM meeting_comments WHERE id=$1', [id])
        return { id }
      }
      if (!data.body && !(data.attachment_ids ?? old.attachments).length) failure(422, 'Enter a comment.')
      await db.query('UPDATE meeting_comments SET body=$2,version=version+1,updated_at=now() WHERE id=$1', [id,data.body])
    } else {
      if (!data.body && !data.attachment_ids?.length) failure(422, 'Enter a comment.')
      if (data.parent_id && !(await db.query(
        'SELECT FROM meeting_comments WHERE id=$1 AND meeting_id=$2 AND parent_id IS NULL', [data.parent_id,meeting])).rowCount) {
        failure(422, 'Reply to a comment on this meeting.')
      }
      const result = await db.query<{ id: string }>(`INSERT INTO meeting_comments(meeting_id,parent_id,body,author_id,agent_id)
        VALUES ($1,$2,$3,$4,$5) RETURNING id`, [meeting,data.parent_id,data.body,actor.id,actor.agent_id])
      id = result.rows[0]!.id
    }
    await attachFiles(db,actor,meeting,data.attachment_ids,id)
    return (await comments(meeting,db,id))[0]!
  })
}
