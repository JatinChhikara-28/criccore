# CricCore on Vercel

## Import the repository

Choose the Next.js preset and the directory containing `package.json` (normally `./`). Leave the build, install and output overrides off. Use Node 22.x, Fluid compute and Vercel's system environment variables. The production build runs `prisma generate && next build`. It never runs database migrations. Use an already provisioned private `criccore` schema.

The checked-in [region configuration](../vercel.json) places functions in Mumbai near the Supabase project. [Next.js configuration](../next.config.mjs) selects the standard `.next` directory for Vercel builds, includes the public database certificate and packages the verification email artwork.

## Set production variables

Add the following values in **Environment Variables**. Scope the live credentials to **Production**. Use a separate database and provider credentials for any previews that need real functionality. Do not give untrusted branches access to live data.

| Name | Value |
| --- | --- |
| `POSTGRES_URL` | Full restricted Supabase app URL in the protected `supabase.env` profile. Preserve the encoded password and `?sslmode=verify-full&sslrootcert=prisma/supabase-ca.crt`. |
| `APP_URL` | Assigned production HTTPS origin, with no path or trailing slash |
| `AUTH_CODE_SECRET` | Fresh production-only secret. Generate it locally with the command below. |
| `RESEND_API_KEY` | Resend sending key |
| `RESEND_FROM` | Sender on the verified domain |
| `GOOGLE_CLIENT_ID` | Production Google web client ID |
| `GOOGLE_CLIENT_SECRET` | Matching web client secret |
| `CLOUDINARY_URL` | Server credential for authenticated avatars |
| `ADMIN_USER_ID` | Optional. Verify the numeric ID in the hosted `criccore.User` table before enabling permanent deletion. |

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep the output private. Never copy the whole local environment, the migration login, the legacy MySQL URL or a localhost database URL. Leave `GOOGLE_EXTRA_ORIGIN` unset. The protected Windows profile lives at `%LOCALAPPDATA%\CricCore\postgres17\supabase.env`. Paste the value only, without the variable name or surrounding quotes.

With `VERCEL=1`, the [pool configuration](../lib/poolOptions.mjs) uses Supabase transaction pooling on port 6543 even if the profile uses session port 5432. The application uses up to two client connections per warm instance. Multiple instances can run simultaneously. Monitor pool usage and function duration when adding viewers.

## After deploying

1. Check the assigned primary domain. Set `APP_URL` to that exact origin. Register it as a Google JavaScript origin and add the same origin followed by `/api/google` as the redirect URI. Redeploy after changing environment variables.
2. Test email verification, Google sign-in, avatar upload and a score save using a dedicated test account. Reload the score to confirm the save.
3. Open a spectator link in a private browser window. Leave it open for over four minutes and score another ball. Check that the score updates after the stream renews. Revoke the link and confirm that the spectator loses access.
4. If the deployment is private, confirm access restrictions before inviting users. Review [backup recovery](../docs/backup-recovery.md) before relying on the hosted instance.

The live route requests a 300-second function duration and renews the stream after 240 seconds. The browser reconnects with the same authorization and retrieves the latest state. Updates across separate instances can take a polling interval. Each open stream still uses function resources. The [single-server deployment](README.md) remains available for sustained traffic.
