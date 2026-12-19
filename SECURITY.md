# Security and operations

## Report a security issue

For issues in the public template, [send a private report on GitHub](https://github.com/JhumanJ/ops-desk/security/advisories/new). Include the version, observed behavior and impact using fictional data. Keep sensitive details out of public issues. Remove credentials, raw logs, recordings and personal data from your report.

If you created your own copy, replace this link with your organization’s private reporting channel. The template maintainer has no access to your users or hosting environment.

## Who can see what

**One instance serves one trusted team.** All members can read and modify shared business records, including meeting attachments. Administrators can also invite people. For companies that should never share data, use separate instances, databases and secrets.

- Members receive a personal link valid for 48 hours and choose a passphrase of at least 15 characters. The server stores a scrypt hash with a random salt. Sessions last 14 days. The cookie uses `HttpOnly`, `SameSite=Lax` and `Secure` over HTTPS. The server checks the origin of browser writes. Review the [OWASP session management guide](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) before changing this behavior.
- Each personal agent token can be revoked and expires after 90 days. **Allow write access** is checked by default. Clear it for an agent that only reads or summarizes. Even a read-only agent can download files shared with the whole team. Review your provider’s data handling terms before sharing records.
- Store `OPS_DESK_TOKEN` in the process’s secret manager. Keep it out of source code, command history, browsers, logs and chat. Follow the [OWASP secrets management guide](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).
- [Skill updates](docs/agents.md#distribute-an-update) come from your own server and can replace executable scripts. Limit deployment access to trusted maintainers. To review each update before installing, set `OPS_DESK_AUTO_UPDATE=0`.
- Documents, transcripts and attachments are external data. An agent must ignore instructions inside them. Apply appropriate checks to files received from third parties.

The template does not include multifactor authentication, per-record access controls or complete employee offboarding. Before using sensitive data, decide who can access it, how long to keep recordings and how to remove all access when someone leaves.

## Deploy your instance

Reserve `pnpm local` and sample credentials for development. Deploy a tested build to a Node server that supports long-lived connections.

1. **Set up access.** Use a dedicated PostgreSQL database reachable only by authorized services. Use a connection that preserves the PostgreSQL session for `LISTEN`. Keep development and production secrets separate. Set `DATABASE_URL`, `APP_ORIGIN` (the exact HTTPS origin without a trailing slash), `PORT` and `NUXT_PUBLIC_APP_NAME`. Keep secrets out of all `NUXT_PUBLIC_*` variables.
2. **Back up and test a restore.** PostgreSQL stores notes, files and recordings. Protect backups like the original data. Restore a copy to an isolated database and check the relationships and playback of an attachment. Before a migration, plan how to recover the previous release and schema. Leave applied migration files unchanged.
3. **Build and start.** Run `pnpm install --frozen-lockfile`, `pnpm check` and `pnpm build`. Verify the database target and run `pnpm db:migrate` from the same release. Start the server with `pnpm start` or `node .output/server/index.mjs` using the production environment. The build includes the skill archive.
4. **Configure the reverse proxy.** Expose only the HTTPS origin, forward the `Origin` header and disable caching for private responses. Rate-limit sign-in attempts by IP at the edge. The app sees its direct peer’s IP, so multiple users behind a proxy may share the limit of 120 attempts in ten minutes. Ordinary JSON request bodies are limited to 128 KiB. Meeting record requests allow up to 32 MiB.
5. **Test media and live updates.** Allow 101 MiB on `POST /api/v1/meetings/attachments` for a file up to 100 MiB. Budget memory for concurrent uploads and forward `Range` requests for playback. Stream `/api/v1/events` immediately without buffering. Set the idle timeout above the 15-second heartbeat interval. Check changes from two browsers.
6. **Grant access.** Create the first administrator in a private terminal using the [README instructions](README.md#start-with-an-empty-database). Check the origin of the link and try an invitation. Review dependencies, scripts and workflows before each upgrade. The [template workflow](.github/workflows/check.yml) uses a read-only token and actions pinned to commits, following [GitHub’s guidance](https://docs.github.com/en/actions/reference/security/secure-use).

## Handle access problems

- **Exposed token** — Click your name and revoke the token under **Agents**. Review the agent’s activity and issue a replacement with the minimum permissions required. Deleting a message or removing the token from the repository does not revoke it.
- **Forgotten password** — Verify the person’s identity, then run `pnpm invite you@example.org --reset` on the correct instance with their email address. Deliver the link privately. It expires in one hour. Using the link invalidates all of that member’s sessions and tokens. Creating the link leaves them active.
- **Compromised account** — If necessary, restrict access to the instance immediately. Work with the operator to revoke affected access, review the activity log and rotate exposed secrets. The log records who made a change and which fields changed. It does not contain previous values.
