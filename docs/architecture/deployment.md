# Deployment

[Architecture index](README.md) · [Vercel setup](../../deploy/vercel.md) · [Linux pilot commands](../../deploy/README.md) · [Readiness checklist](../production-readiness.md)

The application needs a running Next.js server for sessions, API writes and live streams. Using Supabase for data and Cloudinary for images still leaves the web server to host.

## Develop on Windows

Use Node 22.15 and PostgreSQL 17 with the [local database profile](../local-postgres.md). Confirm the migration target is local. From the project root on a fresh checkout, run these commands in PowerShell.

```powershell
npm.cmd ci
npm.cmd run pg:start
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run dev
```

Open [localhost](http://localhost:3000). Configure [email and Google](../ACCOUNTS.md) for account flows. The first build downloads fonts. Stop the development server before building because both modes use `.next-postgres`.

## Share a temporary preview

Run `npm.cmd run share` and wait for the production server to become ready. In a second terminal run `ngrok http http://127.0.0.1:3000`. Preserve the public Host header so origin checks match. The tunnel depends on the computer, server and ngrok process staying online.

Open the forwarding URL in a fresh tab. Test navigation and a signed-in action. Google sign-in requires the allowed origin and its matching `/api/google` callback. For score-only access, create a spectator link from the public origin. Stop the tunnel after the preview.

## Run the Linux pilot

1. Complete [verification](testing.md). Confirm the hosted database schema and a recoverable backup. The image does not run migrations at startup.
2. Build from the project root with `docker build -t criccore:pilot .`. The [Dockerfile](../../Dockerfile) builds the app and runs Node as an unprivileged user. [.dockerignore](../../.dockerignore) limits the build context.
3. Supply server settings through a protected runtime file or secret manager. [Startup validation](../../deploy/validate.mjs) checks the production configuration. Use the [pilot runbook](../../deploy/README.md) for the complete container command.
4. Start one application instance bound to loopback port 3000. Put [nginx](../../deploy/nginx.conf) in front for public HTTPS. Keep buffering disabled for the live stream.
5. Test sign-in, saving a delivery, reloading the score and following it from a second browser. Revoke the spectator link and confirm the viewer loses access.

| Server setting | Purpose |
| --- | --- |
| `APP_URL` | Single public HTTPS origin without a trailing slash |
| `POSTGRES_URL` | Restricted application connection with TLS verification and the supplied CA |
| `AUTH_CODE_SECRET` | Secret for account challenges |
| `RESEND_API_KEY`, `RESEND_FROM` | Delivery through a verified email sender |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | OAuth client registered for the public callback |
| `CLOUDINARY_URL` | Server credentials for protected avatar storage |

Keep values out of source control and browser bundles. When changing domains, update the application origin and Google callback together.
