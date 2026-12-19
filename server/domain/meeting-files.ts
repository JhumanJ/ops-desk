import type { PoolClient } from 'pg'
import type { Actor } from '../utils/auth'
import { failure } from '../utils/request'
import { pool } from '../utils/db'
import { mediaContentType } from '../utils/media-content-type'
import { maxMeetingFileSize } from '../../shared/inline-attachments'
import { meetingTranscriptMaxLength } from '../../shared/meetings'

export const fileFields = `id, name, size_bytes, content_type, '/api/v1/inline/attachments/' || id AS url`
export const linkedFiles = (owner: 'm' | 'c') => `(
  SELECT coalesce(json_agg(files),'[]'::json) FROM (
    SELECT ${fileFields} FROM meeting_files
    WHERE ${owner === 'm' ? 'meeting_id=m.id AND comment_id IS NULL' : 'meeting_id=c.meeting_id AND comment_id=c.id'}
    ORDER BY position
  ) files)`

export async function uploadFile(actor: Actor, name: string, bytes: Buffer) {
  if (!name || name.length > 255 || /[/\\\p{Cc}]/u.test(name)) failure(422, 'Invalid file name.')
  if (!bytes.length || bytes.length > maxMeetingFileSize) failure(413, 'File size must be between 1 byte and 100 MiB.')
  const type = mediaContentType(bytes) ?? 'application/octet-stream'
  let text: string | null = null
  if (/\.(srt|vtt|txt|json)$/i.test(name) && bytes.length <= meetingTranscriptMaxLength * 4) {
    const raw = bytes.toString('utf8')
    if (!raw.includes('\0') && raw.length <= meetingTranscriptMaxLength) text = raw
  }
  await pool.query("DELETE FROM meeting_files WHERE meeting_id IS NULL AND created_at < now() - interval '24 hours'")
  const result = await pool.query(`INSERT INTO meeting_files(name,bytes,content_type,size_bytes,member_id,agent_id,search_text)
    VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${fileFields}`, [name,bytes,type,bytes.length,actor.id,actor.agent_id,text])
  return result.rows[0]
}

export async function getFile(actor: Actor, id: string, metadata: boolean, range?: { start: number, end: number }) {
  const values = [id, actor.id, actor.agent_id]
  const projection = range ? ', substring(bytes FROM $4::int FOR $5::int) AS bytes' : metadata ? '' : ',bytes'
  const { rows } = await pool.query(`SELECT ${fileFields}${projection}
    FROM meeting_files WHERE id=$1 AND (meeting_id IS NOT NULL OR (member_id=$2 AND agent_id IS NOT DISTINCT FROM $3))`,
  range ? [...values,range.start + 1,range.end - range.start + 1] : values)
  if (!rows[0]) failure(404, 'Attachment not found.')
  return rows[0]
}

export async function attachFiles(db: PoolClient, actor: Actor, meetingId: string, ids?: string[], commentId: string | null = null) {
  if (!ids) return
  await db.query(`DELETE FROM meeting_files WHERE meeting_id=$1 AND comment_id IS NOT DISTINCT FROM $2
    AND NOT (id=ANY($3::uuid[]))`, [meetingId, commentId, ids])
  if (!ids.length) return
  const result = await db.query(`UPDATE meeting_files f SET meeting_id=$1, comment_id=$2, position=s.n
    FROM unnest($3::uuid[]) WITH ORDINALITY AS s(id,n)
    WHERE f.id=s.id AND ((f.meeting_id=$1 AND f.comment_id IS NOT DISTINCT FROM $2)
      OR (f.meeting_id IS NULL AND f.member_id=$4 AND f.agent_id IS NOT DISTINCT FROM $5))`,
  [meetingId,commentId,ids,actor.id,actor.agent_id])
  if (result.rowCount !== ids.length) failure(422, 'This file is unavailable or already attached elsewhere.')
}
