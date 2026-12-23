<p align="center">
  <img src="app/icon.svg" width="92" height="92" alt="CricCore cricket bat and ball" />
</p>

<h1 align="center">CricCore</h1>
<p align="center"><strong>Every ball counts.</strong><br/>Live cricket scoring, tournament management and player records for limited-overs matches.</p>

<p align="center">
  <a href="package.json"><img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-0A0B10?logo=nextdotjs&amp;logoColor=white" /></a>
  <a href="app"><img alt="React 19" src="https://img.shields.io/badge/React-19-1F4FFF?logo=react&amp;logoColor=white" /></a>
  <a href="app/globals.css"><img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-0B1E7A?logo=tailwindcss&amp;logoColor=white" /></a>
  <a href="prisma/schema.prisma"><img alt="Prisma 7" src="https://img.shields.io/badge/Prisma-7-1F4FFF?logo=prisma&amp;logoColor=white" /></a>
  <a href="docs/architecture/database.md"><img alt="PostgreSQL 17" src="https://img.shields.io/badge/PostgreSQL-17-0B1E7A?logo=postgresql&amp;logoColor=white" /></a>
</p>

<p align="center">
  <a href="#match-day">Match day</a> · <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">Architecture</a> · <a href="#verification">Testing</a> ·
  <a href="#field-guide">Documentation</a>
</p>

![CricCore dashboard with a live chase, match history, performance chart and rankings](docs/readme/dashboard.png)

**Royals need 13 runs from 8 balls.** The scorer has the keypad open. Spectators are following the chase on their phones. When the next delivery lands, one entry updates the score, the required run rate and the live scorecard.

*The screenshots follow a fictional five-over match between Royals and Falcons.*

## Match day

### 01 · Pick the sides

Build a private library of players and teams. A player can represent different clubs under one profile, so their career totals follow them across teams. Choose a one-off match, schedule a series or draw a tournament with groups, round-robin fixtures or knockouts.

### 02 · Score the over

Tap a run value for a simple delivery. For a combination, select the extra, dismissal or fielding event first. CricCore tracks the strike, legal balls and free hits. Use **Undo**, **Redo** or edit a past delivery to correct the score.

![Glass Cobalt scoring console showing Royals at 49 for 2 with a target of 62 and eight balls left](docs/readme/console.png)

**Share the chase.** Create a spectator link or QR code from the scoring screen. Viewers can follow the commentary and scorecard without a scorer account. Revoke the link when the match is over.

### 03 · Read the innings

Nikhil Das is unbeaten on 24 off 10. Switch innings to see how Falcons set the target, or scroll down for partnerships, fall of wickets and the delivery history.

![Royals scorecard with batting, bowling, extras, runs per over and innings progress](docs/readme/scorecard.png)

### 04 · Hand out the awards

<p align="center"><img src="public/awards.png" width="270" alt="CricCore's golden duck, cricket trophy and optional pig award" /></p>

- **Player of the Match** combines batting, bowling and fielding points. The scorer can override the automatic pick.
- **Ducks** appear beside batters dismissed for zero. Profiles also count golden ducks.
- **Suar of the Match** is an optional group award based on points per opportunity. It stays off until the scorer confirms the group's agreement.
- **Rankings** score batters, bowlers, all-rounders and fielders on a 0–1,000 scale. Compare players across teams, formats and competitions using the [rating formulas](docs/RATINGS.md).

## Quick start

The local scripts target **Windows PowerShell, Node.js 22.15, npm and PostgreSQL 17**. Browser tests also use Microsoft Edge. The first build needs network access for Google Fonts.

1. From the project root, run `npm.cmd ci`.
2. Follow the [Windows PostgreSQL guide](docs/local-postgres.md) to configure the local database and roles. Check that the migration target is your development database.
3. Configure [email delivery and Google sign-in](docs/ACCOUNTS.md). Keep local credentials in `.env.local` and the protected database profile.
4. Start the app.

```powershell
npm.cmd run pg:start
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run dev
```

Open [CricCore on localhost](http://localhost:3000), choose **Profile → Create account**, verify your email and select **New match**.

On the configured Windows machine, use `npm run dev:local` for local data or `npm run admin:cloud` for [live Supabase administration](http://localhost:3100/admin). Check the database banner before changing records. See [database selection and verification](docs/ACCOUNTS.md#choose-the-database-on-windows).

<details>
<summary><strong>Share a local production build through ngrok</strong></summary>

1. Stop the previous Next.js server with Ctrl+C in its terminal. PostgreSQL starts automatically on this configured machine.
2. Run `npm.cmd run share` and wait for the production server to report Ready. The command checks both loopback addresses before building. If CricCore is already running in production, skip the rebuild and reuse that server.
3. In a second terminal run `ngrok http http://127.0.0.1:3000`. Keep the public Host header intact. Open the HTTPS forwarding address and refresh any tabs that previously loaded the development build.

Use `npm.cmd run dev` only for local development. Stop the tunnel before switching back to development. Google sign-in is limited to APP_URL and the optional GOOGLE_EXTRA_ORIGIN with their registered callbacks. A public tunnel URL needs its own matching Google OAuth configuration. For viewers who only need a scorecard, generate a spectator link from the public origin.

</details>

<details>
<summary><strong>Inspect the local database and manage migrations</strong></summary>

- Use POSTGRES_URL for the application and POSTGRES_MIGRATION_URL for migrations. The Prisma CLI reads the migration URL from the protected local profile on this machine, or from the process environment for releases.
- Run `npm.cmd run pg:studio` or `npm.cmd run pg:dbeaver` to inspect local PostgreSQL. Never reset a database with user data.
- PostgreSQL migrations live in `prisma/postgresql`. The original MySQL schema and migrations remain in `prisma/mysql.prisma` and `prisma/migrations`. Legacy snapshot commands cover MySQL only.
- Run `npm.cmd run db:migrate:test` before individual integration tests. Tests use the local `criccore_test` database. They never take their destination from deployment URLs.

The converted build uses an independent database. Existing MySQL accounts become available in PostgreSQL only after a separate data import. Keep the original MySQL server and its backups until cutover has been verified.

</details>

## How it works

```mermaid
flowchart LR
  A[Scorer] -->|Delivery| B[Next.js API]
  B --> C[Replay and validate]
  C -->|Prisma transaction| D[(PostgreSQL)]
  D -->|Committed revision| E[Live stream]
  E -->|Server-sent events| F[Spectators]
  D -->|Finished matches| G[Stats and rankings]
  classDef blue fill:#0b1e7a,color:#fff,stroke:#899fff
  classDef mint fill:#2bd49a,color:#0a0b10,stroke:#189471
  class B,C,E blue
  class D mint
```

Each scoring command carries the match revision. If two tabs try to save the same revision, one succeeds and the other must reload. When the scorer corrects a delivery, CricCore replays the innings to rebuild the figures. [Trace a delivery through the code](docs/architecture/scoring.md).

<details>
<summary><strong>Explore the source tree</strong></summary>

- `app/api` contains account, library, match, scoring, streaming, competition and sharing endpoints.
- `lib/scoring.mjs` replays commands. The score endpoint commits edits, delivery records and player totals together.
- `lib/series.mjs`, `lib/tournament.mjs` and `lib/tournamentServer.js` handle competition rules and stage locks.
- `lib/statistics.mjs` and `lib/ratings.mjs` derive statistics and rankings from finished matches.
- `app/globals.css` and `app/dashboard.css` define the shared light and glass cobalt design. Page-specific styles live beside each route.

</details>

## Verification

Keep the local database running and port 3422 free. Stop any Next development server using the same project before building. The browser suite starts and stops its own production server, creates temporary accounts and cleans up their records. It requires installed Edge and deliberately checks the local database address. Run `npm.cmd run verify` for the standard sequence.

| Command | Coverage |
| --- | --- |
| `npm.cmd run lint` | ESLint and React checks |
| `npm.cmd test` | Scoring, fixtures, tournament progression, statistics and ratings |
| `npm.cmd run db:check` | Constraints and transaction rollback on the local database |
| `npm.cmd run build` | Production compilation and route generation |
| `npm.cmd run test:browser` | Account, library, scoring, recovery, sharing, series, tournaments, stats and rankings |
| `npm.cmd run test:admin` | Administrator verification, deletion and fixture replay on disposable records |
| `npm.cmd run test:concurrent` | Concurrent score submissions, viewers and link revocation |

Browser previews are written to `.next-postgres/*.png` and may be replaced on rebuild. Use temporary test accounts for previews. The tests exercise a single browser engine at multiple viewport widths.

## Deployment

For Vercel, follow the [import settings, production variables and smoke tests](deploy/vercel.md). The app selects the Mumbai region and uses Supabase transaction pooling on Vercel.

The [Linux pilot runbook](deploy/README.md) covers Docker, nginx, Supabase PostgreSQL and Cloudinary. Review [production readiness](docs/production-readiness.md) and [encrypted backup recovery](docs/backup-recovery.md) before inviting scorers.

<details>
<summary><strong>Private deployment checklist</strong></summary>

1. Provision PostgreSQL with separate runtime and migration roles. Set POSTGRES_URL for the application and POSTGRES_MIGRATION_URL for release migrations. Verify the provider TLS certificate and restrict access to server-side clients.
2. Install from the lockfile, generate Prisma Client and build. Back up the target database and apply migrations once per release. Keep migration credentials out of the running application. Do not copy the local data directory to the web host.
3. Start with `npm run start` behind HTTPS. Forward the public Host header unchanged. Writes check the browser origin against it. Use a server that supports persistent server-sent events. Disable buffering and caching on /api/live and allow idle time beyond the 12-second keep-alive.
4. Verify registration, saving, reconnecting, spectator access and revocation on the intended host. A localhost QR code only works on the machine hosting it. Share links generated on the reachable host.
5. This setup has email-verified registration and database-backed throttling. Restrict access to intended scorers at the hosting layer for a private deployment. Before public exposure configure database transport protection, network-level rate limits, backups and monitoring.

</details>

## Field guide

| I want to… | Start here |
| --- | --- |
| Score a match or run a competition | [Scoring guide](docs/SCORING.md) · [Match awards](docs/SCORING.md#match-awards-and-ducks) |
| Understand player comparisons | [Statistics and ratings](docs/RATINGS.md) |
| Configure email, sign-in or the administrator | [Account setup](docs/ACCOUNTS.md) · [Authentication](docs/architecture/authentication.md) |
| Work on the application | [Architecture index](docs/architecture/README.md) · [Frontend](docs/architecture/frontend.md) · [Backend](docs/architecture/backend.md) |
| Operate an instance | [Database](docs/architecture/database.md) · [Deployment](docs/architecture/deployment.md) · [Testing](docs/architecture/testing.md) |

<p align="center"><a href="#criccore">Back to the top ↑</a></p>
