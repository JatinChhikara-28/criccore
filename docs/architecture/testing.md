# Testing and troubleshooting

[Architecture index](README.md) · [npm scripts](../../package.json)

## Choose a check

| PowerShell command | Coverage |
| --- | --- |
| `npm.cmd run lint` | ESLint checks |
| `npm.cmd test` | Vitest unit tests |
| `npm.cmd run db:check` | Database integration checks inside a rolled-back transaction |
| `npm.cmd run test:accounts` | Account flows in a browser |
| `npm.cmd run test:admin` | Dedicated local admin and scorer, simulated verification email, protected deletion, fixture replay, locks and library preservation |
| `npm.cmd run test:browser` | Accounts, library, scoring, live viewing, series, tournaments and rankings |
| `npm.cmd run test:concurrent` | 24 viewers, competing score submissions, revision updates and link revocation |
| `npm.cmd run verify` | Lint, unit tests, client generation, test migrations, database checks, production build and browser suites |

## Run the full local checks

Install dependencies and configure [local PostgreSQL](../local-postgres.md) and Microsoft Edge. Stop any running CricCore server using the same build directory. Run the concurrency test separately after verification succeeds.

```powershell
npm.cmd run pg:start
npm.cmd run verify
npm.cmd run test:concurrent
```

For individual integration checks, run `npm.cmd run db:generate` and `npm.cmd run db:migrate:test` first. Browser checks also need a current `npm.cmd run build`. The [test database helper](../../scripts/test-db.mjs) targets local `criccore_test`. The [browser runner](../../scripts/check-library.mjs) starts its test server on port 3422 and uses [provider stubs](../../scripts/test-providers.cjs). A passing browser run does not confirm live email delivery or a real Google callback.

## Investigate a failure

| Symptom | First thing to check |
| --- | --- |
| Prisma reports a missing table or column | Check the test target, applied migrations and generated client. |
| Browser suite cannot start | Check the Edge installation, port 3422 and production build. |
| A score save conflicts | Inspect the revision and reload the match. A competing write should produce one conflict. |
| A viewer only updates after refreshing | Inspect `/api/live` and proxy buffering. See [backend](backend.md). |
| A player's totals look low | Check the central player ID, finished status and filters. See [scoring](scoring.md). |

After a fix, rerun the failing check before repeating the full suite. Keep real provider credentials and hosted data out of local test fixtures.
