# Database

[Architecture index](README.md) · [Deployment](deployment.md)

CricCore uses PostgreSQL through Prisma. The [schema](../../prisma/schema.prisma) defines the tables and relationships. [lib/db.js](../../lib/db.js) connects through the PostgreSQL adapter with up to five connections per server process or two per Vercel instance. Run `npm.cmd run db:generate` after changing the schema to refresh the generated client.

## What gets stored

| Models | Purpose |
| --- | --- |
| `User`, `Session`, `LoginEvent`, `EmailChallenge`, `AuthLimit` | Scorer identity, active devices, login history, one-time challenges and request limits |
| `Player`, `Team`, `TeamPlayer` | Private player library and current team memberships |
| `Competition`, `TournamentGroup`, `CompetitionTeam`, `Fixture` | Competition settings, entrants, groups and scheduled games |
| `Match`, `MatchTeam`, `MatchPlayer` | Match settings, revision and participating squads |
| `ScoreChange`, `Innings`, `Delivery`, `Dismissal`, `FieldingEvent` | Scoring history and the events produced by replaying it |
| `PlayerMatchStats`, `Ranking` | Per-match figures and a ranking model. The current rankings screen calculates scores from filtered performances. |
| `ShareLink` | Hashed access token for a shared match and its revocation state |

### Why a player can represent two teams

Suppose Mira plays for Blue on Saturday and Green on Sunday. Add the same `Player` to both rosters through `TeamPlayer`. Each match records its own participants through `MatchTeam` and `MatchPlayer`. The player ID connects both appearances for career totals, while a team filter isolates one appearance. Creating another player with the same name splits that history.

## Choose the database before running commands

| Target | How to recognize it | Intended use |
| --- | --- | --- |
| Windows development | `127.0.0.1:55432`, database `criccore`, schema `public` | Local work and inspection |
| Windows tests | Database `criccore_test` | Disposable integration and browser test data |
| Supabase | Session pooler on the Linux pilot, transaction pooler on Vercel, database `postgres`, private schema `criccore` | Hosted application data using the restricted `criccore_app` role |

Local and hosted records do not sync automatically. Check the target without printing the connection string. `POSTGRES_URL` selects the application connection. [Prisma configuration](../../prisma.config.mjs) uses `POSTGRES_MIGRATION_URL` for schema changes.

On the configured Windows machine, run `npm.cmd run pg:start` followed by `npm.cmd run pg:studio` or `npm.cmd run pg:dbeaver` to inspect local tables. See [local PostgreSQL](../local-postgres.md) for the protected profile and setup.

## Schema changes and recovery

Use `npm.cmd run db:migrate` for the configured local target and `npm.cmd run db:migrate:test` for tests. Review [PostgreSQL migrations](../../prisma/postgresql) separately for the hosted private schema before applying changes. The [MySQL schema](../../prisma/mysql.prisma) and `db:backup` belong to the earlier installation.

For the configured Supabase backup, `npm.cmd run pg:backup` creates an encrypted snapshot and `npm.cmd run pg:verify` checks recovery in a disposable database. The snapshot excludes transient sessions, challenges, rate limits and Cloudinary files. Keep the recovery key separate from the encrypted copies. Follow the [recovery guide](../backup-recovery.md) for restore procedures.
