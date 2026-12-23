# CricCore production readiness

## Hardening follow-up

The assessment below documents the initial baseline. Since then, the application gained per-request script nonces, framing and browser restrictions, a Linux image, a rate-limited nginx template, and an encrypted backup schedule with local restore verification. See [deployment](../deploy/README.md) and [recovery](backup-recovery.md). The proxy settings and HSTS take effect only when installed at the public edge.

Dashboard idle polling now uses one query per cycle. Concurrent spectator reads for the same link and revision can share work. A local test with 24 simultaneous viewers received all five updates in 205, 88, 95, 89 and 91 ms respectively. One of two competing writes committed and the other returned a conflict. Revocation closed all streams. The local run does not establish a production capacity limit. Run `npm run test:concurrent` after building with the test database configured.

## Initial assessment

**Recommendation — run a private pilot before public launch.** A single Node server in Mumbai is the best starting point for latency-sensitive scoring against the existing Mumbai database. No hosting service was provisioned during this review.

## What was checked

- Both npm audits returned zero known advisories. All 46 unit tests passed. The new integration script passed ESLint.
- Supabase reported no security or health findings. Its performance advisor listed 25 unused indexes on a database with no match history. Keep these until realistic usage can be measured.
- The database adapter uses the restricted application role, the private criccore schema and a five-connection pool. The production profile uses certificate and hostname verification. Browser-facing roles have no schema access. Account isolation is enforced on the server.
- Reviewed session handling, email challenges, Google sign-in, profile images, score writes, spectator link rotation, revocation, response caching and the streaming loop. Session cookies use HttpOnly and SameSite=Lax, and nonlocal hosts enable Secure. Account responses are private and non-cacheable. Spectator credentials travel in an authorization header. Live OTP delivery and Google consent on a public hostname still need a launch test.
- The existing local production build ran in a separate process on loopback port 3456 with a separate environment and the actual Mumbai database. A synthetic account created a match, issued a spectator link, recorded three deliveries, read history, revoked the link and deleted its account. Email was simulated and Google and Cloudinary were isolated from live providers.
- The clean-up check found six users and six login events, identical field by field to local PostgreSQL. Zero sessions, email challenges, matches and share links remained. Three rate-limit rows were present. Two were active at the first count. Limits expire by time and old rows are cleaned by the app. The one-time import verifier expects zero counters and therefore failed its empty-state check after the run. No counters were reset.

## Performance observations

Single desktop Edge session with a 390 px viewport. The app ran locally, with network round trips to Mumbai. These measurements are a smoke test, not a capacity estimate or a hosted latency guarantee.

| Operation | Observed time |
| --- | ---: |
| Home page first byte / load | 28 / 452 ms |
| Home page script transfer | 156 KiB |
| Mock code issue / account creation | 2,683 / 3,070 ms |
| Create match | 1,413 ms |
| Create spectator link / first event | 419 / 842 ms |
| Save three balls, individually | 962 / 867 / 902 ms |
| Additional wait for each spectator update | 343 / 367 / 258 ms |
| Read match history, three times | 412 / 406 / 406 ms |
| Revoke link and receive stream closure | 302 ms |

The median ball save was 902 ms. Median total time from score submission to observed spectator update was 1,234 ms. The three samples are too few for percentile or concurrency claims. A hosted pilot should measure repeated writes in a full innings and several viewers, including disconnects and reconnects.

## Before opening registration

1. **Recovery.** The existing backup commands cover MySQL. Establish encrypted PostgreSQL backups with retention and a tested restore into a disposable database. [Supabase Free has no automatic daily backups](https://supabase.com/kb/faqs/platform/free-plan-backups). Include a separate Cloudinary recovery plan.
2. **Deployment package.** Several app directories, migrations, the generated-client setup and the public Supabase CA file are untracked. Review the release files before deploying from Git. Exclude local database folders, account exports, secrets and test artifacts. Build with `npm ci` and `npm run build` so Prisma generates its client. Include `prisma/supabase-ca.crt` at runtime. A clean Linux checkout was not tested.
3. **Browser and edge controls.** The tested homepage sent none of Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, Referrer-Policy or Permissions-Policy. Add frame restrictions, nosniff and suitable referrer and permissions policies. Validate a report-only CSP against Next.js before enforcing it. Require HTTPS, preserve the original host, configure HSTS after validating HTTPS, and set edge request and connection limits. Confirm the final public origin, Google callback and sender settings.
4. **Capacity.** Each active dashboard checks its session and three aggregates about every three seconds when idle. Each spectator rechecks access periodically. Scoring also replays match history. Keep the first deployment to one process. Each additional process can create five connections against the role limit of twelve. Reserve memory for concurrent password checks and measure actual pool wait times before scaling.
5. **Streaming.** Disable proxy buffering and caching for the event stream. Keep raw request credentials out of logs. Test one full match including a quiet interval, network reconnection and spectator revocation through the final hostname. [Next.js streaming guidance](https://nextjs.org/docs/app/guides/self-hosting#streaming-and-suspense).
6. **Environment separation.** Keep development on local PostgreSQL. Set production POSTGRES_URL through the hosting secret store, with the restricted account and verify-full. Use the hosting origin for APP_URL and omit development tunnels. Use a separate production AUTH_CODE_SECRET. Never run the local public-schema migration command against the private cloud schema. Rehearse the cloud migration process before future schema changes.

## Hosting shortlist

Approximate monthly US dollar prices for app hosting only. Database, media, mail, tax, transfer overages, backups and domain costs are separate.

| Option | Starting configuration | Fit |
| --- | --- | --- |
| [AWS Lightsail](https://aws.amazon.com/lightsail/pricing/) in [Mumbai](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-regions-and-availability-zones-in-amazon-lightsail.html) | $12 per month, 2 GB Linux with public IPv4 | First choice for proximity and control of the live stream. Requires server patching, TLS, process supervision and monitoring. |
| [DigitalOcean App Platform](https://docs.digitalocean.com/products/app-platform/details/pricing/) in [BLR](https://docs.digitalocean.com/products/app-platform/details/availability/) | $10 per month, fixed 1 GiB service | Managed alternative. Test memory under concurrent sign-ins and check streaming through the managed edge. |
| [Railway Hobby](https://docs.railway.com/pricing/plans) in [Singapore](https://docs.railway.com/deployments/regions) | $5 monthly minimum including $5 usage | Simple pilot, with cross-region database calls. [HTTP streams have a 15-minute limit](https://docs.railway.com/networking/public-networking/specs-and-limits) even with heartbeats. Test automatic reconnection. |
| [Vercel Hobby](https://vercel.com/legal/terms) in [Mumbai](https://vercel.com/docs/regions) | Free for eligible personal use | Useful for previews. The [five-minute function limit](https://vercel.com/docs/functions/limitations) forces stream reconnections. Verify certificate packaging and connection pooling for serverless execution. |

## Repeatability

The check in `scripts/check-supabase.mjs` is intentionally excluded from the default suite. It needs the existing Windows credential profile, a production build, Edge and an unused loopback port. Running it creates temporary live data and consumes rate-limit quota. Use a staging project for ongoing automated tests.
