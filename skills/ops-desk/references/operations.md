# Using the API

The client adds `/api/v1` to every path. An installed copy keeps the server origin in `origin.txt`. Start with `GET /agent` and verify the owner. A 401 means credentials are missing, expired or revoked. A 403 means the current access does not allow the operation. Respect that restriction.

To create a token, the user clicks their name and opens **Account settings → Agents**. Supply it to the process as `OPS_DESK_TOKEN` through a secret manager. Install Node 24 and `unzip` to receive updates.

## Search

```sh
api="$HOME/.agents/skills/ops-desk/scripts/api.mjs"
node "$api" GET /agent
node "$api" GET '/clients?q=Example%20Studio'
node "$api" GET '/contacts?q=contact%40example.org'
node "$api" GET "/tasks?client_id=$client&limit=50&offset=0"
node "$api" GET "/tasks/$task/activity"
```

Set `client` and `task` to the UUIDs you found. The `status=pending` filter includes `open` and `in_progress`. Without a status filter, searches include archived or completed records. Use a contact ID for `contact_id` and a team member ID for `assignee_id`.

## Write after verification

Use these examples only when the user has asked you to create or close a task. Set `task` to the task ID and replace the example version with the one from your latest read.

```sh
printf '%s' '{"title":"Prepare the presentation","status":"open"}' | node "$api" POST /tasks --json -
node "$api" GET "/tasks/$task"
printf '%s' '{"version":1,"status":"done"}' | node "$api" PATCH "/tasks/$task" --json -
node "$api" GET "/tasks/$task/activity"
```

Create people, organizations and clients with `name`. A person can have an `organization_id` or a `client_id` for a client organization. A task can link to both `client_id` and `contact_id`, even when the contact works for another company. Link only relevant records. Use `null` to remove a date or relationship. Archive a client or contact with `"status":"archived"`. A 422 means the fields or links need correction.

## Directory

Search all organizations with `GET /organizations?q=…`. Use `is_client=false` for organizations that are not clients. Store email addresses and phone numbers in `email`, `secondary_emails`, `phone` and `secondary_phones`. Both secondary fields are arrays of strings. Search for these values too before creating a record. Notes support Markdown.

## Meetings, mentions and review

`GET /meetings/options` lists available IDs. The `from` and `to` filters are inclusive and use `YYYY-MM-DD`. The available types are `meeting`, `call`, `update` and `other`. Supply `occurred_on` and `start_time` (HH:MM in Paris time) only when known.

Filter by `organization_id`, `client_id`, `contact_id`, `participant_id` or `task_id`. Check the date and links before writing. Use `organization_ids` for all organizations, including clients. Past meetings keep their original organization when a contact changes employers.

For an authorized operation, use verified IDs for the variables below. Keep sensitive data in a private local file. After each upload, assign the returned `id` to `audio` or `srt`. Assign the meeting ID returned by the creation call to `meeting`.

```sh
node "$api" GET "/contacts?organization_id=$org"
node "$api" GET /members
node "$api" GET "/meetings?organization_id=$org&from=2027-01-01&to=2027-01-31"
node "$api" POST /meetings/attachments --file interview.wav
node "$api" POST /meetings/attachments --file interview.srt
printf '{"title":"Interview","notes":"## Decision\\nReview the quote","contact_ids":["%s"],"participant_ids":["%s"],"task_ids":["%s"],"attachment_ids":["%s","%s"]}' "$person" "$member" "$task" "$audio" "$srt" | node "$api" POST /meetings --json -
node "$api" GET "/meetings/$meeting"
node "$api" GET "/inline/attachments/$audio?mode=metadata"
node "$api" GET "/inline/attachments/$audio" > interview-copy.wav
node "$api" GET "/meetings/$meeting/comments"
printf '{"body":"Review with [@Contact](/contacts/%s)."}' "$person" | node "$api" POST "/meetings/$meeting/comments" --json -
```

- **Attachments** — Each file is limited to 100 MiB. Attach its ID to a meeting or comment using `attachment_ids` and the same token that uploaded it. Download only what you need. Use `?mode=media` for HTTP byte ranges on audio and video.
- **Transcripts** — Prefer SRT or WebVTT. TXT and segmented JSON files should include “transcript” in their names. Use matching base names for the recording and transcript. In the app, open **Transcript**, select the correct recording, search for a passage and click its timestamp if available. Check the original text if uncertain. A mention alone is insufficient evidence of attendance.
- **Edits** — `PATCH /meetings/{id}` requires the current version and changes. Each array you send replaces that entire set. Keep all required IDs, especially attachment IDs. Omitting an existing attachment from a submitted list deletes it. A field left out of the request stays unchanged.
- **Mentions** — Use the record’s actual name and path in `[@Name](/contacts/UUID)`.
- **Replies** — Send `body` and use the top-level comment’s own ID as `parent_id` in the new reply. Only the author can edit a comment, using `PATCH /meetings/{id}/comments/{commentId}` with `version` and `body`.
- **Deletion** — Only delete when asked. Send `DELETE` to the meeting or comment URL with `--json` and the current version. This permanently deletes the associated files. A comment with replies cannot be deleted directly.

## Updates

An installation with `origin.txt` checks for a new ZIP on first use and on the next call after 15 minutes. A read token is enough. Run `node scripts/api.mjs update` from the skill directory to force a check. Set `OPS_DESK_AUTO_UPDATE=0` to disable automatic checks. Updates can replace executable scripts, so install only from a trusted instance. Reread the skill when it changes. The next command uses the new version.
