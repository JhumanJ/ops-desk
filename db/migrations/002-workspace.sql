CREATE TABLE clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'prospect' CHECK (status IN ('prospect','active','archived')),
  website text,
  notes text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  client_id uuid REFERENCES clients,
  email text,
  phone text,
  role text,
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON contacts(client_id);
CREATE UNIQUE INDEX ON contacts(lower(email)) WHERE email IS NOT NULL;

CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done')),
  client_id uuid REFERENCES clients,
  contact_id uuid REFERENCES contacts,
  assignee_id uuid REFERENCES members,
  due_on date,
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tasks(client_id);
CREATE INDEX ON tasks(contact_id);
CREATE INDEX ON tasks(assignee_id);
CREATE INDEX ON tasks(status,due_on);

CREATE TABLE activity (
  resource text NOT NULL,
  record_id uuid NOT NULL,
  version integer NOT NULL,
  member_id uuid NOT NULL REFERENCES members,
  agent_id uuid REFERENCES agent_tokens,
  fields text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(resource, record_id, version)
);

-- Keep the payload free of names, notes, e-mail addresses and credentials.
CREATE FUNCTION notify_workspace() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  msg jsonb := jsonb_build_object('resource',TG_TABLE_NAME);
BEGIN
  IF TG_OP <> 'DELETE' THEN
    msg := msg || jsonb_build_object('current',jsonb_strip_nulls(jsonb_build_object(
      'id', NEW.id, 'clientId', to_jsonb(NEW)->'client_id', 'contactId', to_jsonb(NEW)->'contact_id')));
  END IF;
  IF TG_OP <> 'INSERT' THEN
    msg := msg || jsonb_build_object('previous',jsonb_strip_nulls(jsonb_build_object(
      'id', OLD.id, 'clientId', to_jsonb(OLD)->'client_id', 'contactId', to_jsonb(OLD)->'contact_id')));
  END IF;
  PERFORM pg_notify('ops_live',msg::text);
  RETURN NULL;
END $$;
CREATE TRIGGER clients_changed AFTER INSERT OR UPDATE OR DELETE ON clients
  FOR EACH ROW EXECUTE FUNCTION notify_workspace();
CREATE TRIGGER contacts_changed AFTER INSERT OR UPDATE OR DELETE ON contacts
  FOR EACH ROW EXECUTE FUNCTION notify_workspace();
CREATE TRIGGER tasks_changed AFTER INSERT OR UPDATE OR DELETE ON tasks
  FOR EACH ROW EXECUTE FUNCTION notify_workspace();
CREATE TRIGGER members_changed AFTER INSERT OR UPDATE OF name OR DELETE ON members
  FOR EACH ROW EXECUTE FUNCTION notify_workspace();
