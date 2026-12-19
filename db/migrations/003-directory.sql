-- The portfolio is a subset of the directory. All previous ids and foreign keys survive.
ALTER TABLE clients RENAME TO organizations;
ALTER TABLE organizations ADD COLUMN is_client boolean NOT NULL DEFAULT true,
  ADD COLUMN email text, ADD COLUMN phone text,
  ADD COLUMN secondary_emails text[] NOT NULL DEFAULT '{}',
  ADD COLUMN secondary_phones text[] NOT NULL DEFAULT '{}';
ALTER TABLE organizations ALTER COLUMN is_client SET DEFAULT false;
CREATE VIEW clients AS SELECT * FROM organizations WHERE is_client WITH LOCAL CHECK OPTION;
UPDATE activity SET resource='organizations' WHERE resource='clients';
ALTER TRIGGER clients_changed ON organizations RENAME TO organizations_changed;

ALTER TABLE contacts RENAME COLUMN client_id TO organization_id;
ALTER TABLE contacts ADD COLUMN secondary_emails text[] NOT NULL DEFAULT '{}',
  ADD COLUMN secondary_phones text[] NOT NULL DEFAULT '{}';
-- Enforce uniqueness across primary and secondary addresses, including simultaneous writes.
CREATE TABLE contact_emails (
  email text PRIMARY KEY, contact_id uuid NOT NULL REFERENCES contacts ON DELETE CASCADE
);
CREATE INDEX ON contact_emails(contact_id);
INSERT INTO contact_emails SELECT lower(email),id FROM contacts WHERE email IS NOT NULL;
CREATE FUNCTION index_contact_emails() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM contact_emails WHERE contact_id=NEW.id;
  INSERT INTO contact_emails SELECT lower(address),NEW.id
    FROM unnest(array_prepend(NEW.email,NEW.secondary_emails)) address WHERE address IS NOT NULL;
  RETURN NULL;
END $$;
CREATE TRIGGER contact_addresses AFTER INSERT OR UPDATE OF email,secondary_emails ON contacts
  FOR EACH ROW EXECUTE FUNCTION index_contact_emails();

-- Tasks may only point at a member of the portfolio.
CREATE FUNCTION check_task_client() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.client_id IS NOT NULL AND NOT EXISTS (SELECT FROM clients WHERE id=NEW.client_id) THEN
    RAISE foreign_key_violation;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_task_client BEFORE INSERT OR UPDATE OF client_id ON tasks
  FOR EACH ROW EXECUTE FUNCTION check_task_client();

CREATE OR REPLACE FUNCTION notify_workspace() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  msg jsonb := jsonb_build_object('resource',TG_TABLE_NAME);
BEGIN
  IF TG_OP <> 'DELETE' THEN
    msg := msg || jsonb_build_object('current',jsonb_strip_nulls(jsonb_build_object(
      'id', NEW.id, 'clientId', coalesce(to_jsonb(NEW)->'client_id',to_jsonb(NEW)->'organization_id'), 'contactId', to_jsonb(NEW)->'contact_id')));
  END IF;
  IF TG_OP <> 'INSERT' THEN
    msg := msg || jsonb_build_object('previous',jsonb_strip_nulls(jsonb_build_object(
      'id', OLD.id, 'clientId', coalesce(to_jsonb(OLD)->'client_id',to_jsonb(OLD)->'organization_id'), 'contactId', to_jsonb(OLD)->'contact_id')));
  END IF;
  PERFORM pg_notify('ops_live',msg::text);
  RETURN NULL;
END $$;
