# Ops Desk

Build an internal app for your team with a coding agent. Start with a working directory, client records, tasks and meetings. Assign a task, link it to a meeting and watch a teammate complete it in real time.

**[First changes](docs/first-changes.md)** · **[Architecture](docs/architecture.md)** · **[API and agents](docs/agents.md)** · **[Security](SECURITY.md)**

## Create your own app

1. On GitHub, click **Use this template → Create a new repository**. Pick a name and choose **Private** for your company. Your copy has [its own history](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template).
2. Clone your new repository and open it in your editor or coding agent.
3. Give your coding agent this prompt.

> Read AGENTS.md and the README. I want to try the app on my computer. Check the prerequisites, install dependencies and start my local copy. Preserve any existing data and settings. Give me the URL and the command to create my first account in a private terminal. Do not create any tokens. Once the app is running, ask me which business process I want to simplify first. Keep everything local.

You can develop the app without an API key. A coding agent follows [AGENTS.md](AGENTS.md). If you later want an agent to **work with your team’s data**, install the [Ops Desk skill](skills/ops-desk/SKILL.md) and give it a dedicated token.

> **Before entering real data** — Each installation serves one trusted team. All members can see the records, notes and recordings. Review the [access model and deployment checklist](SECURITY.md) before going live.

## Start with an empty database

Install Node 24 using the version in [`.nvmrc`](.nvmrc), pnpm 10.28.1 and Docker with Compose. Start Docker, then run these commands from the project root.

```sh
pnpm install --frozen-lockfile
pnpm local
```

On first launch, `pnpm local` creates a private `.env` file, generates a random password and sets up a dedicated PostgreSQL volume. It starts the database, applies migrations and launches the app. Open [127.0.0.1:3030](http://127.0.0.1:3030) or use the URL printed in your terminal if that port was busy. Subsequent launches reuse the same settings.

**Create your first account** — Open a second private terminal in the project root. Replace the example address with your own.

```sh
pnpm invite you@example.org --admin
```

Open the single-use link printed in the terminal. Enter your name, choose a passphrase of at least 15 characters and sign in. The link expires in 48 hours. Keep it out of chats and screenshots. The app does not send email automatically.

**Stop and restart** — Press `Ctrl+C` to stop the app. Run `docker compose stop` to stop the database and keep its volume. Run `pnpm local` to start both again. Keep a private backup of your `.env`.

<details>
<summary>I already have PostgreSQL or an existing .env file</summary>

Use a dedicated development database on PostgreSQL 15 or later. If you have no `.env`, copy [`.env.example`](.env.example) to `.env`. Set `DATABASE_URL` and the exact `APP_ORIGIN` without a trailing slash. Match `PORT` to the origin. The sample credentials are for local development only.

Check which database you are targeting before running `pnpm db:migrate`. Then run `pnpm dev` and use the same invitation command as above. The `pnpm local` command is reserved for the development database provided by Compose.

</details>

## Try it out

| Goal | Where to start |
| --- | --- |
| Track a prospect | Open **Contacts → Organizations**, create a company and add people. **Add to clients** keeps the existing links and history. You can also add people without an organization. |
| Assign work | In **Tasks**, choose an assignee, due date and client. Select **All statuses** to find and reopen a completed task. |
| Keep meeting records | Click **New meeting** on a record. Add Markdown notes, a transcript, audio or video files and comments. Internal meetings can have no client. |
| Try real-time updates | Open **Tasks** in two windows. Create a task in the first and complete it in the second. Both lists update without a reload. If edits conflict, your draft stays available. |
| Invite a teammate | Click your name and select **Team**. Administrators can create a personal invitation link. Remote teammates need an instance they can reach from their browsers. |
| Connect an agent | Click your name and select **Agents**. Download the skill and create a dedicated token. **Allow write access** is checked by default. Clear it for read-only access. Follow the [installation guide](docs/agents.md). |

Use `Ctrl/Cmd + K` to search the workspace, `/` to search the current page, `N` to create a record and `Ctrl/Cmd + Enter` to submit a form. Type `@` to mention a record. Click your name and open **Account** to change your preferences.

## Make it yours

Start with a specific need, such as “Every Monday, show me which clients to follow up with and when we last spoke.” The [first changes guide](docs/first-changes.md) has prompts you can copy, ways to check the results and a larger example.

The app uses Nuxt 4, Vue, Nuxt UI, Nitro, TypeScript, Zod and PostgreSQL. It ships without user accounts. The UI and agents call the same [`/api/v1` endpoints](docs/openapi.json). The [architecture guide](docs/architecture.md) traces a change from the form to the database and walks through adding a field. Each build bundles the skill. [Installed copies check for updates](docs/agents.md#distribute-an-update) when used.

## Verify changes

```sh
pnpm check
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

`pnpm check` checks the OpenAPI specification, TypeScript and unit tests. End-to-end tests need Chromium, `unzip` and a **local** PostgreSQL account that can create databases. `pnpm local` sets this up for you. Use `TEST_DATABASE_URL` to point to a different local test server.

The suite creates a temporary database, migrates fictional records and exercises two users, agents, media playback and skill updates. It drops only the test database. [GitHub Actions](.github/workflows/check.yml) runs these checks on pushes and pull requests.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| Docker is unavailable | Start Docker and check `docker compose version`. If Docker has run out of networks, see [local troubleshooting](docs/first-changes.md#local-troubleshooting). |
| An invitation expired or the origin was rejected | Use the exact URL printed in the terminal. Avoid switching between `localhost` and `127.0.0.1`. Reissue an unused invitation with the original command. |
| A saved port is in use | Identify the program using it. See [which settings to change together](docs/first-changes.md#local-troubleshooting). |
| Live updates stop after deployment | Check `/api/v1/events`, the reverse proxy and the PostgreSQL connection used for `LISTEN`. See the [deployment checklist](SECURITY.md#deploy-your-instance). |

## License

Ops Desk is available under the [MIT License](LICENSE). Keep the copyright and permission notices in copies of the software.
