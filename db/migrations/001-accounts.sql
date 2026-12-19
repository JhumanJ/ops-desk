CREATE TABLE members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL CHECK (email = lower(email)),
  name text NOT NULL,
  password_hash text NOT NULL,
  is_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE invitations (
  email text PRIMARY KEY,
  digest text UNIQUE NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('admin', 'join', 'reset')),
  expires_at timestamptz NOT NULL
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members,
  digest text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days'
);
CREATE INDEX ON sessions(member_id);

CREATE TABLE agent_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members,
  name text NOT NULL,
  digest text UNIQUE NOT NULL,
  can_write boolean NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '90 days',
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX ON agent_tokens(member_id);

CREATE TABLE login_attempts (
  key text PRIMARY KEY,
  attempts integer NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE FUNCTION notify_access() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('ops_live', 'reauthorize:' || COALESCE(NEW.member_id, OLD.member_id)::text);
  RETURN NULL;
END $$;
CREATE TRIGGER session_changed AFTER DELETE OR UPDATE ON sessions
  FOR EACH ROW EXECUTE FUNCTION notify_access();
CREATE TRIGGER token_changed AFTER INSERT OR UPDATE OR DELETE ON agent_tokens
  FOR EACH ROW EXECUTE FUNCTION notify_access();
