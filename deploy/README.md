# CricCore private pilot

The Linux image uses one unprivileged Node process and a five-connection PostgreSQL pool. Keep one application instance for the pilot. The database login allows 12 connections, including backup and maintenance traffic. Live event notifications are process-local, with database polling for changes from other instances.

## Build and run

Build from the project root with `docker build -t criccore:pilot .`. The Docker context uses an allowlist and excludes the local credentials, dumps, tests and MySQL data. The image contains the public Supabase CA and no runtime passwords. It does not apply migrations on startup.

Provide these **server-only** settings through the deployment secret manager or a protected env file outside the project. The example commands below assume a Linux host, nginx running on that host and a root-readable env file.

| Setting | Value |
| --- | --- |
| APP_URL | Exactly one public HTTPS origin without a trailing slash |
| ADMIN_USER_ID | Optional single administrator. Verify the numeric ID against the target database's `criccore.User` table before enabling [permanent deletion](../docs/ACCOUNTS.md). |
| POSTGRES_URL | Production app login from the protected Supabase profile. Keep verify-full and the relative CA path. |
| AUTH_CODE_SECRET | A fresh random secret for this deployment, at least 32 characters |
| GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET | Web OAuth credentials registered to the live origin and its /api/google callback |
| RESEND_API_KEY and RESEND_FROM | Transactional sender credentials for the verified domain |
| CLOUDINARY_URL | Authenticated server credential for private images |

Omit GOOGLE_EXTRA_ORIGIN, the migration account and development credentials. Never pass secrets as build arguments. The startup validator checks the project and refuses development settings.

```sh
docker run -d --name criccore --restart unless-stopped \
  --env-file /etc/criccore/runtime.env \
  --publish 127.0.0.1:3000:3000 criccore:pilot
```

Serve HTTPS using the nginx template in this directory. Replace the example domain and certificate paths, obtain a certificate with automatic renewal, validate with `nginx -t`, then reload nginx. Restrict Internet access to the proxy. The template assumes nginx receives client traffic directly. If another proxy sits in front, configure trusted upstream addresses before using the IP limits. Access logs omit query strings. Restrict access to error logs and configure retention.

The proxy sets a one-day HSTS trial, caps live streams at 48 per IP and throttles bursts. Adjust for shared venue networks after a hosted trial. HTML uses a fresh nonce per response. Do not cache HTML or event streams at an upstream proxy. CSS still allows inline styles for the existing dynamic UI. Keep the production app on HTTPS and verify the external OAuth redirect, email delivery, avatar access, streaming latency, reconnects and revocation at the final hostname before opening registration.

## Recovery and rollback

Keep a previous image tag and switch back by launching that image with the same protected settings. Changing images does not roll back data. Review schema compatibility before a release. Use the private criccore schema on Supabase, never the local public-schema migration workflow.

The Windows backup job is separate from the container. Keep that workstation available until an independent backup service is configured. Use the verified recovery procedure in the project documentation. Do not rely on the old MySQL backup for new PostgreSQL records.
