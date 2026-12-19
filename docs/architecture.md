# Architecture and extensions

## Follow a task update

A user opens `app/pages/[collection]/[id].vue`. `useRecord` fetches the current version. `RecordEditor.vue` initializes the draft once, extracts the changed fields and sends `PATCH /api/v1/tasks/{id}`. An agent sends the same JSON with its own token.

The handler in `server/api/v1/[...path].ts` checks the identity and HTTP method. `server/domain/records.ts` validates the body, runs `UPDATE … WHERE id = … AND version = …` and records the changed field names in `activity`. The API reads back the record and returns it. The history identifies the actors and fields without storing previous values.

A SQL trigger sends the previous and current IDs once the transaction commits. One PostgreSQL listener per process relays events over `/api/v1/events`. Browser tabs share a SharedWorker when available. `useOpsLive` batches changes and `affectsQuery` selects the affected keys. Moving a task updates its list and both clients’ counts.

When a connection recovers, the stream sends `reset` and active views fetch the current state. Events contain no record text or files. Drafts remain local. If two people save the same version, the second gets a conflict and can compare their draft with the latest record. The app does not merge text automatically.

## Where code belongs

| Location | Responsibility |
| --- | --- |
| `db/migrations/` | Constraints, references, indexes and notifications |
| `shared/records.ts` and `shared/meetings.ts` | Fields, statuses, Zod validators, types and filters |
| `server/domain/` | Business logic and transactions independent of the browser |
| `server/api/v1/` | HTTP API shared by team members and agents |
| `server/api/auth/` and `server/api/account/` | Sessions, invitations and personal tokens |
| `app/components/` and `app/pages/` | Layout, navigation, forms and accessibility |
| `app/composables/` and `app/utils/` | Queries, mutations, refresh logic and formatting |
| `skills/ops-desk/` | Instructions and standalone API client distributed to agents |

## Directory, clients and meetings

`organizations` is the source table. `clients` is an updatable view of rows with `is_client` set. Migration 003 preserves existing keys and history. `server/domain/records.ts` checks the version before converting an organization to a client. `contacts.organization_id` is optional. For compatibility, the API also returns `client_id` when the person belongs to a client organization.

A task can link to a client and a separate contact, such as a supplier. Contact email addresses, when supplied, must be unique regardless of case. Names can repeat. Completed tasks and archived records remain accessible by URL.

`server/domain/meetings.ts` separates explicitly selected organizations from those inferred from people and tasks. The link table captures each related organization when the link is first made. The `meeting_all_organizations` view combines both sources without duplicates. Leaving an array out of an update preserves the links. Sending an empty array clears them. Read the version and relationships before submitting an edit. Filtered `RelatedMeetings` lists use the same queries as the main page. Notifications also refresh previously linked records.

Attachments live in `meeting_files`. The server identifies media from the content, checks file access and reads the requested bytes for a valid range. An attachment belongs to one meeting or one comment. Deleting its owner also deletes the file. The transcript readers in `app/utils/` preserve the original text and turn off synchronization when cues conflict. Use synthetic media for tests.

The interface uses English labels and US English date formatting. API dates use `YYYY-MM-DD`. Meeting start times use Paris time and are stored as wall-clock values. If you change the team’s time zone, decide how to interpret existing times and update the form, calendar and skill together.

## Example — add a client industry

Suppose the team wants to filter clients by industry. Start with one optional field.

1. Create `db/migrations/005-client-industry.sql` or use the next available number.

```sql
ALTER TABLE organizations ADD COLUMN industry text;
CREATE INDEX organizations_industry_idx ON organizations(industry);
CREATE OR REPLACE VIEW clients AS SELECT * FROM organizations WHERE is_client WITH LOCAL CHECK OPTION;
```

2. In `shared/records.ts`, add `industry: z.string().trim().min(1).max(100).nullable()` to the `client` schema. Both creation and update schemas derive from it. Add `industry: z.string().trim().min(1).max(100).optional()` to `filters.clients` for exact matching.
3. In `server/domain/records.ts`, add `r.industry` to the fields returned by both the `clients` and `organizations` projections. Include it in free-text search if useful. The equality filter loop already handles validated fields that match column names. A calculated filter needs its own parameterized condition.
4. In `app/components/RecordEditor.vue`, initialize `draft.industry` from the record, add the field to the form and send `industry: draft.industry.trim() || null` alongside `website` in `payload()`. Show it in `app/pages/[collection]/[id].vue` and add its display name to `fieldNames` for the activity history.
5. In `app/pages/[collection]/index.vue`, display the client filter and pass `industry` to `useRecords` only when it has a value. Reset pagination to page 1 when the filter changes. Events for `organizations` cover both projections. Check that the client leaves the filtered list when the industry changes.
6. Run `pnpm db:migrate` and `pnpm openapi`. Add a `GET /clients?industry=Manufacturing` example to the skill. Cover creation, reading, filtering, updates, clearing with `null` and rejection of writes with a read-only token. In `scripts/e2e.mjs`, use the previous response’s `version` for the next update. Verify that a stale version produces a 409 conflict. Run the [checks in the README](../README.md#verify-changes).

## When to add a module

A record with its own identity, lifecycle and interactions usually needs a table and routes. For quotes, keep `client_id` as the reference, define states and transitions on the server and expose the operations to agents. Converting a quote to an invoice may require a dedicated handler, a transaction and protection against retries creating duplicate invoices. Keep these rules in the domain layer. The generic controller handles simple operations.

A view that combines several resources needs its own query key. Declare which events invalidate it and test moving a record between parents. Never put note contents or contact details in a refresh event.
