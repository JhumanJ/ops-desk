# Connect an agent

Each agent gets its own token. The personal account that issued it determines who receives credit for its actions. The app and command-line client use the same business logic.

## Installation

1. Click your name and open **Account settings → Agents**. Download the ZIP and copy the installation instructions for your agent. They verify the download and install the skill in `~/.agents/skills/ops-desk`. Use a POSIX shell, Node 24 and `unzip`. The installed `origin.txt` records the address of this instance.
2. Create a named token. **Allow write access** is checked by default. Clear it to grant read-only access. The token appears once. Supply it to the agent process through your secret manager as `OPS_DESK_TOKEN`. Keep it out of chats, command lines, the repository and the origin file.
3. Check access from the agent process.

```sh
api="$HOME/.agents/skills/ops-desk/scripts/api.mjs"
node "$api" GET /agent
node "$api" GET '/tasks?status=pending&limit=5'
```

To run the client from the repository, set `OPS_DESK_URL` to your instance’s origin. Automatic updates require an installed copy with `origin.txt`. Each installation belongs to one instance. A remote agent needs a reachable address. A loopback address points to the machine where the agent runs.

## Permissions

| Operation under `/api/v1` | Required scope |
| --- | --- |
| `GET /agent`, `/members`, `/openapi.json`, `/agent/skill.zip` and `/events` | `read` |
| `GET /{collection}`, `/{collection}/{id}` and `/{collection}/{id}/activity` | `read` |
| `POST /{collection}` and `PATCH /{collection}/{id}` | `write` |
| `GET /search`, `/meetings/options`, `/meetings/{id}/comments`, `/inline/attachments/{id}` (original, `mode=metadata` or `mode=media`) | `read` |
| `POST /organizations/{id}/client`, `/meetings/attachments` and `/meetings/{id}/comments` | `write` |
| `PATCH` or `DELETE /meetings/{id}/comments/{commentId}` by the author, `DELETE /meetings/{id}` | `write` |

The collections are `clients`, `contacts`, `organizations`, `tasks` and `meetings`. Write access includes read access. The OpenAPI specification served by the API lists operations for the token’s scopes. The server enforces those scopes on every request. Tokens expire after 90 days and can be revoked under **Agents**.

Personal account actions require a human. Sign-in, activation and sign-out use a browser session or a personal invitation link. Only administrators can invite members under **Team**. A personal session is required to create and revoke tokens under **Agents**. Agents cannot delegate their access or invite members.

## Prepare and review a meeting

Verify the date, organization and actual attendees against the member list, directory and attributed speech. Flag ambiguous identities and reuse confirmed UUIDs. An organization keeps its ID when it becomes a client. Past meetings stay linked to that organization when a contact changes employers.

The [skill guide](../skills/ops-desk/references/operations.md#meetings-mentions-and-review) covers filters, multipart uploads, comments and verification. Meeting notes support Markdown. Preserve the wording and timestamps from the original transcript.

An uploaded file is private until the same actor attaches it to a meeting or comment. Once attached, all members and agents with read access to that instance can retrieve it. The next upload removes unattached files that are over 24 hours old. Check the attachments before removing a link or deleting a meeting.

## Update a record safely

Read the record again, check `version` and send only the changes along with that version. After a 409 conflict, compare the current record to the requested result. If the outcome of a create or update is uncertain, check the activity before repeating the request. The [operations guide](../skills/ops-desk/references/operations.md) has command examples.

For a long-running integration, open `GET /api/v1/events` in an SSE client with an `Authorization: Bearer …` header. On `reset`, refetch the views you follow. On `invalidate`, inspect `resource`, `current` and `previous`. The stream carries IDs. Use activity history for an audit trail because changes that happen during a disconnection are not replayed individually.

## Distribute an update

The build bundles the four files declared in `nuxt.config.ts` and computes a SHA-256 digest for the ZIP. After changing the skill, rebuild and deploy it with the matching API version. If you add a file, update the allowlist in the skill’s `scripts/update.mjs` and the update test. Changing the ZIP layout may require manual reinstallation.

In development, restart `pnpm dev` after editing the skill. The ZIP and digest are calculated at startup. A hosted instance distributes the version bundled in its most recent deployment.

The installed copy checks for an update on the first `scripts/api.mjs` call and the first call after 15 minutes. There is no background job. A read token is enough. Run `node "$api" update` to force a check at any time. Set `OPS_DESK_AUTO_UPDATE=0` to turn off automatic checks.

Before replacing files, the client validates the origin, digest, file list and script syntax. The scripts are executable, so use a trusted instance. After an update, reread `SKILL.md` and the relevant references. The next invocation runs the new scripts. An agent that has already loaded older instructions needs to read them again. If an automatic update fails, the client reports the problem and attempts the requested operation with the current installation.

## Account safeguards

Passwords use scrypt with a random salt per account and one of the [OWASP password storage profiles](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). Activation and recovery links are single-use and expire, following [OWASP account recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#url-tokens). Anyone holding a valid link can use it. Share it only with the intended recipient. Agent tokens and session secrets are random and only their digests are stored in the database.
