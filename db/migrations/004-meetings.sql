CREATE TABLE meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, kind text NOT NULL DEFAULT 'meeting' CHECK (kind IN ('meeting','call','update','other')),
  occurred_on date, start_time time, duration_minutes integer, source_url text,
  notes text NOT NULL DEFAULT '', transcript text NOT NULL DEFAULT '',
  author_id uuid NOT NULL REFERENCES members,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON meetings(occurred_on,start_time);
CREATE TABLE meeting_organizations (
  meeting_id uuid REFERENCES meetings ON DELETE CASCADE, organization_id uuid REFERENCES organizations,
  position integer NOT NULL, PRIMARY KEY(meeting_id,organization_id)
);
CREATE TABLE meeting_contacts (
  meeting_id uuid REFERENCES meetings ON DELETE CASCADE, contact_id uuid REFERENCES contacts,
  organization_id uuid REFERENCES organizations, position integer NOT NULL, PRIMARY KEY(meeting_id,contact_id)
);
CREATE TABLE meeting_tasks (
  meeting_id uuid REFERENCES meetings ON DELETE CASCADE, task_id uuid REFERENCES tasks,
  organization_id uuid REFERENCES organizations, position integer NOT NULL, PRIMARY KEY(meeting_id,task_id)
);
CREATE TABLE meeting_participants (
  meeting_id uuid REFERENCES meetings ON DELETE CASCADE, participant_id uuid REFERENCES members,
  position integer NOT NULL, PRIMARY KEY(meeting_id,participant_id)
);
CREATE INDEX ON meeting_organizations(organization_id);
CREATE INDEX ON meeting_contacts(contact_id);
CREATE INDEX ON meeting_contacts(organization_id);
CREATE INDEX ON meeting_participants(participant_id);
CREATE INDEX ON meeting_tasks(task_id);
CREATE INDEX ON meeting_tasks(organization_id);
-- Keep the affiliation captured when the person or task was first linked.
CREATE VIEW meeting_all_organizations AS
  SELECT meeting_id,organization_id,min(position) AS position FROM (
    SELECT * FROM meeting_organizations
    UNION ALL SELECT meeting_id,organization_id,position+1000 FROM meeting_contacts
    UNION ALL SELECT meeting_id,organization_id,position+2000 FROM meeting_tasks
  ) grouped WHERE organization_id IS NOT NULL GROUP BY meeting_id,organization_id;

CREATE TABLE meeting_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), meeting_id uuid NOT NULL REFERENCES meetings ON DELETE CASCADE,
  parent_id uuid, body text NOT NULL, author_id uuid NOT NULL REFERENCES members,
  agent_id uuid REFERENCES agent_tokens, version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(meeting_id,id), FOREIGN KEY(meeting_id,parent_id) REFERENCES meeting_comments(meeting_id,id)
);
CREATE INDEX ON meeting_comments(meeting_id,created_at);
-- An upload is private until it is attached, once, in the same transaction as the write.
CREATE TABLE meeting_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, content_type text NOT NULL,
  bytes bytea NOT NULL, search_text text, size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 104857600),
  member_id uuid NOT NULL REFERENCES members, agent_id uuid REFERENCES agent_tokens,
  created_at timestamptz NOT NULL DEFAULT now(), meeting_id uuid REFERENCES meetings ON DELETE CASCADE,
  comment_id uuid, position integer,
  FOREIGN KEY(meeting_id,comment_id) REFERENCES meeting_comments(meeting_id,id) ON DELETE CASCADE,
  CHECK (size_bytes=octet_length(bytes))
);
-- PostgreSQL can slice an uncompressed, out-of-line bytea without loading the complete recording.
ALTER TABLE meeting_files ALTER COLUMN bytes SET STORAGE EXTERNAL;
CREATE INDEX ON meeting_files(meeting_id,comment_id);
CREATE INDEX ON meeting_files(created_at) WHERE meeting_id IS NULL;

-- Only ids go over the live channel, including old and new related records.
CREATE FUNCTION notify_meeting() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ref jsonb;
  msg jsonb := jsonb_build_object('resource','meetings');
BEGIN
  IF TG_OP <> 'INSERT' THEN
    ref := to_jsonb(OLD);
    msg := msg || jsonb_build_object('previous',jsonb_strip_nulls(jsonb_build_object(
      'id',coalesce(ref->'meeting_id',ref->'id'),'clientId',ref->'organization_id',
      'contactId',ref->'contact_id','taskId',ref->'task_id','memberId',ref->'participant_id')));
  END IF;
  IF TG_OP <> 'DELETE' THEN
    ref := to_jsonb(NEW);
    msg := msg || jsonb_build_object('current',jsonb_strip_nulls(jsonb_build_object(
      'id',coalesce(ref->'meeting_id',ref->'id'),'clientId',ref->'organization_id',
      'contactId',ref->'contact_id','taskId',ref->'task_id','memberId',ref->'participant_id')));
  END IF;
  PERFORM pg_notify('ops_live',msg::text);
  RETURN NULL;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['meetings','meeting_contacts','meeting_organizations','meeting_tasks','meeting_participants','meeting_comments']
  LOOP
    EXECUTE format('CREATE TRIGGER meeting_changed AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION notify_meeting()',t);
  END LOOP;
END $$;
