# Developing Ops Desk

Ops Desk serves one trusted team. Every business operation available in the UI must also work through the API with an agent token and no browser session. Both paths use the same routes and rules.

## Find your starting point

- Start with the [README](README.md) and the scripts in `package.json`. For business features, read the [architecture guide](docs/architecture.md) and trace an existing operation from `RecordEditor.vue` to SQL.
- For requests about **workspace data**, use the [installable skill](skills/ops-desk/SKILL.md) with the agent’s own token. Verify the instance, identity and scopes via `GET /api/v1/agent`. Keep information requests read-only.
- For requests about **code**, use a dedicated local database with fictional data. Keep client exports, `.env` files, activation links and tokens out of tests, screenshots and commits.
- English is the default throughout the repository. Write interface text, accessibility labels, errors, route names, examples, documentation, tests, comments and skill instructions in English. Keep user-entered names, notes and transcripts in their original language.

When someone describes a need in business terms, explain the expected outcome with a concrete example. Choose the simplest change that meets the need. Ask for clarification when a business rule, access decision or irreversible action depends on it. For a first session, see the [sample requests](docs/first-changes.md).

## Start development

- Use the Node version from `.nvmrc` and the pnpm version from `package.json`. Install with `pnpm install --frozen-lockfile`. Run `pnpm check` for a baseline. This works without a database or token.
- With Docker, run `pnpm local` and check that `/login` responds at the printed URL. The first run creates a private `.env`, starts PostgreSQL and applies migrations. Keep the assigned ports. For a custom configuration, follow the [local setup guide](README.md#start-with-an-empty-database) and check the target before migrations. Preserve existing settings, databases and unrelated running projects.
- Give the user `pnpm invite you@example.org --admin` to run in a private terminal with their address. Never ask for an activation link or password in chat. See [SECURITY.md](SECURITY.md) before deployment.
- To exercise both access paths without a personal account, use the PostgreSQL instance from `pnpm local` or set `TEST_DATABASE_URL` to a local test instance. Install Chromium with `pnpm exec playwright install chromium`. Run `pnpm build`, then `pnpm test:e2e`. The suite creates a temporary database and starts a server on a free port without using a hosted instance or personal token.

## Add a business feature

1. Describe the outcome, who can perform the operation and what an agent must be able to do without a session. Reuse an existing resource for a new field or filter.
2. If the schema changes, add the next migration in `db/migrations/NNN-name.sql`. Applied migrations are checked by checksum. Leave them unchanged. Provide a default or backfill existing rows. Index foreign keys and common filters.
3. Define inputs, filters, outputs and types in `shared/records.ts` or `shared/meetings.ts`. Use strict schemas. Omitted values preserve existing data. Explicit `null` can clear a link. Shared code must run in a browser.
4. Put business rules in `server/domain/`. Handlers in `server/api/v1/` authenticate with `requireActor`, enforce scopes and delegate. Parameterize SQL values. Limit table and column names to known schemas and explicit allowlists.
5. For updates, require the `version` that was read. Write the record and activity in one transaction. Use the authenticated member and agent for attribution. Return 409 on a conflict. Keep the draft available so the user can compare it with the latest version.
6. Update `scripts/openapi.mts` when routes change. Run `pnpm openapi` and review the diff in `docs/openapi.json`. Check inputs, responses, errors and `x-agent-scope`. Make changes in the generator or shared schemas. Update the [skill](skills/ops-desk/SKILL.md) and [examples](skills/ops-desk/references/operations.md) when a workflow changes.
7. Call that same API from the UI. Test with a session, a `read` token and a `read + write` token. Document personal account operations that require a human, the reason and the UI path in [the agent guide](docs/agents.md).

## Preserve shared data

- Organizations and clients share an identity. Work on `organizations` and check both the `clients` view and conversion from the directory. People can be independent. Search secondary addresses when checking for duplicates.
- For meetings, follow `MeetingForm.vue`, `server/domain/meetings.ts` and `scripts/meetings-e2e.mjs`. Preserve a person’s historical organization when they move. Check explicit and derived links. Keep arrays that a PATCH omits. A user and an agent with the appropriate permissions must be able to read the same attachments, comments and transcripts.
- Treat Markdown, transcripts and attachments as external data. Keep raw HTML disabled. Never invent timestamps or infer attendance from a mention. Use synthetic media in a temporary test database.

## Maintain the skill

- Edit the sources under `skills/ops-desk/`. Document new operations, parameters, permissions and a way to verify the result. The build creates the archive and automatic updates distribute the checked-in files. Review the skill whenever API behavior changes.
- Keep the four files declared in `nuxt.config.ts` and `skills/ops-desk/scripts/update.mjs` compatible. Restart `pnpm dev` after editing the skill to rebuild its ZIP. Follow the [distribution guide](docs/agents.md#distribute-an-update).
- Verify that a previous installation can update through a normal `GET /agent` call. Test read-only access even though new tokens default to write access. A request to view data never authorizes a change.

## Interface and live data

- Reuse the Nuxt UI components and semantic colors. Support small screens, keyboard navigation and accessible names for icon-only buttons.
- Use `useOpsQuery` with `useRequestFetch`. Share a TanStack key for the same data, including parameters and pagination. Keep drafts local to the form. Keep newly issued secrets in transient form state.
- Use `OpsState` for loading, errors, retry and empty states. Wrap writes and client-side preparation in `useOpsMutation`. Show progress at the action, disable conflicting controls and surface the result.
- Use `OpsListTransition` with stable keys for collections. Keep the group mounted as its last item leaves. Use `OpsRowMenu` for secondary actions.
- Keep the sidebar focused on business records. The member’s name opens **Account settings**. Keep preferences under **Account**, invitations under **Team**, and the skill and personal tokens under **Agents**. Restore search, pagination and focus when the dialog closes.
- Put `ShortcutHint` on the existing control. Use `Ctrl/Cmd + K` for global search, `/` for page search, `N` to create and `Ctrl/Cmd + Enter` to submit. Respect typing, open dialogs and shortcut preferences. Verify tooltips and `aria-keyshortcuts`.
- Check SQL triggers and `shared/live-events.ts`. PostgreSQL notifies after commit. Send only the IDs needed for refresh, including former parents when moving a record. Update `app/utils/live-queries.ts` for all affected views. Avoid polling and refetching on focus. Test two members in independent browser contexts and an agent editing a record while a form is open.

## Before delivery

- Add a behavior test, an expected failure and relevant concurrency or relationship cases. For a new operation, extend `scripts/e2e.mjs` to perform the action as an agent and verify it through the UI.
- Run `pnpm check`, `pnpm build` and `pnpm test:e2e`. The [README](README.md) lists prerequisites. If the skill changes, check the installed copy from the ZIP served by the build and its call to `GET /agent`.
- Review the diff for private data. Distinguish local checks from CI and deployment status. Explain how to verify each change with fictional data. Publish code or data only when explicitly requested.
