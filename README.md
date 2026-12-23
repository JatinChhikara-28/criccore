# CricCore

[How CricCore works](docs/architecture/README.md) · [Frontend](docs/architecture/frontend.md) · [Backend](docs/architecture/backend.md) · [Database](docs/architecture/database.md) · [Deployment](docs/architecture/deployment.md)

CricCore is a Next.js App Router application for scoring limited-overs cricket. It uses React, JavaScript, Tailwind CSS, Prisma and PostgreSQL 17. Each scorer has a private library. Spectators can follow a single match through a revocable link.

[Accounts, Resend, Google and backups](docs/ACCOUNTS.md) · [Scoring and competition guide](docs/SCORING.md) · [Statistics and ratings](docs/RATINGS.md)

[Linux pilot package](deploy/README.md) · [Encrypted PostgreSQL recovery](docs/backup-recovery.md)

## Run on this Windows machine

Use PowerShell with Node 22.15, npm, PostgreSQL 17 and Microsoft Edge. See [local PostgreSQL](docs/local-postgres.md) for the Windows service and connection details. Install dependencies with `npm.cmd ci` on a fresh checkout.

The converted build uses an independent database. Existing MySQL accounts become available in PostgreSQL only after a separate data import. Keep the original MySQL server and its backups until cutover has been verified.

```powershell
npm.cmd run pg:start
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run dev
```

Configure [email delivery and Google](docs/ACCOUNTS.md) before registering. Open [CricCore](http://localhost:3000). Choose **Profile → Create account** and use a password of 10–128 characters. Open the library to create players and teams or start a new match from the dashboard. The first build needs network access to download Google fonts.

## Share a local production build through ngrok

1. Stop the previous Next.js server with Ctrl+C in its terminal. PostgreSQL starts automatically on this configured machine.
2. Run `npm.cmd run share` and wait for the production server to report Ready. The command checks both loopback addresses before building. If CricCore is already running in production, skip the rebuild and reuse that server.
3. In a second terminal run `ngrok http http://127.0.0.1:3000`. Keep the public Host header intact. Open the HTTPS forwarding address and refresh any tabs that previously loaded the development build.

Use `npm.cmd run dev` only for local development. Stop the tunnel before switching back to development. Google sign-in is limited to APP_URL and the optional GOOGLE_EXTRA_ORIGIN with their registered callbacks. A public tunnel URL needs its own matching Google OAuth configuration. For viewers who only need a scorecard, generate a spectator link from the public origin.

## Manage the local database

- Use POSTGRES_URL for the application and POSTGRES_MIGRATION_URL for migrations. The Prisma CLI reads the migration URL from the protected local profile on this machine, or from the process environment for releases.
- Run `npm.cmd run pg:studio` or `npm.cmd run pg:dbeaver` to inspect local PostgreSQL. Never reset a database with user data.
- PostgreSQL migrations live in `prisma/postgresql`. The original MySQL schema and migrations remain in `prisma/mysql.prisma` and `prisma/migrations`. Legacy snapshot commands cover MySQL only.
- Run `npm.cmd run db:migrate:test` before individual integration tests. Tests use the local `criccore_test` database. They never take their destination from deployment URLs.

## Verification

Keep the local database running and port 3422 free. Stop any Next development server using the same project before building. The browser suite starts and stops its own production server, creates temporary accounts and cleans up their records. It requires installed Edge and deliberately checks the local database address. Run `npm.cmd run verify` for the full sequence.

| Command | Coverage |
| --- | --- |
| `npm.cmd run lint` | ESLint and React checks |
| `npm.cmd test` | Scoring, fixtures, tournament progression, statistics and ratings |
| `npm.cmd run db:check` | Constraints and transaction rollback on the local database |
| `npm.cmd run build` | Production compilation and route generation |
| `npm.cmd run test:browser` | Account, library, scoring, recovery, sharing, series, tournaments, stats and rankings |

Browser previews are written to `.next-postgres/*.png` and may be replaced on rebuild. Use temporary test accounts for previews. The tests exercise a single browser engine at multiple viewport widths.

## Deploy a private instance

1. Provision PostgreSQL with separate runtime and migration roles. Set POSTGRES_URL for the application and POSTGRES_MIGRATION_URL for release migrations. Verify the provider TLS certificate and restrict access to server-side clients.
2. Install from the lockfile, generate Prisma Client and build. Back up the target database and apply migrations once per release. Keep migration credentials out of the running application. Do not copy the local data directory to the web host.
3. Start with `npm run start` behind HTTPS. Forward the public Host header unchanged. Writes check the browser origin against it. Use a server that supports persistent server-sent events. Disable buffering and caching on /api/live and allow idle time beyond the 12-second keep-alive.
4. Verify registration, saving, reconnecting, spectator access and revocation on the intended host. A localhost QR code only works on the machine hosting it. Share links generated on the reachable host.
5. This setup has email-verified registration and database-backed throttling. Restrict access to intended scorers at the hosting layer for a private deployment. Before public exposure configure database transport protection, network-level rate limits, backups and monitoring.

## Code map

- `app/api` contains account, library, match, scoring, streaming, competition and sharing endpoints.
- `lib/scoring.mjs` replays commands. The score endpoint commits edits, delivery records and player totals together.
- `lib/series.mjs`, `lib/tournament.mjs` and `lib/tournamentServer.js` handle competition rules and stage locks.
- `lib/statistics.mjs` and `lib/ratings.mjs` derive statistics and rankings from finished matches.
- `app/globals.css` and `app/dashboard.css` define the shared light and glass cobalt design. Page-specific styles live beside each route.
