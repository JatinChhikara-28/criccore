# Scorer accounts and recovery

## Configure the single administrator

In the Supabase Table Editor, choose schema `criccore`, open `User` and match your verified email to the numeric `id`. Set `ADMIN_USER_ID` to that number in `.env.local` and restart Next.js. Set it separately in the deployment environment. Check the ID against each database before switching environments. An unset or invalid value disables admin access. Never use a public environment variable for this setting.

Open the shield icon or `/admin`. The dashboard spans all scorers. Match, series and tournament pages also show deletion controls on the administrator's own records. Permanent deletion requires recent verification, a separate record-specific email code and typed `DELETE`. Check the scorer ID, record ID, title, date and affected counts. If anything changes, close and review again. Each email code expires after ten minutes or five failed attempts. Requesting another code is subject to email limits.

## Choose the database on Windows

| Command | Dashboard | Protected profile under `%LOCALAPPDATA%\CricCore\postgres17` |
| --- | --- | --- |
| `npm run dev:local` | http://localhost:3000/admin | `local.env` |
| `npm run admin:cloud` | http://localhost:3100/admin | `supabase.env` |

The two databases are independent. Refresh reads only the selected database. Check the banner before editing. The cloud command builds a separate copy of the full app bound to loopback. Any changes there affect live Supabase records. Keep port 3100 private. Each launch uses its own session cookie name and leaves `.env.local` unchanged.

The cloud command checks that the verified, active account for `ADMIN_USER_ID` has the same email locally and in Supabase. If IDs differ, set `CLOUD_ADMIN_USER_ID` to the verified Supabase account ID in `.env.local` to select it explicitly. Append `-- --check` to either command to validate the profile without launching Next.js. For Google sign-in on port 3100, add `http://localhost:3100` and `http://localhost:3100/api/google` as an additional origin and redirect URI.

Deletion is immediate. Deleting a competition removes its fixtures, group and squad assignments and all associated matches, including locked rounds. Deleting one match clears its scoring history, awards, spectator links and lineup snapshots. Its original competition fixture reopens for replay. Individual locked results cannot be deleted. Player and team library entries remain. Rankings and career totals use the remaining finished matches.

There is no deletion audit table or trash. Existing backups, provider email history and infrastructure logs have their own retention periods. Scorers can still close their own account using the separate account-removal flow.

## Use the admin dashboard

The server checks the verified account and session on each request. Changes and exports require a login or admin verification within the past 15 minutes. When prompted, send a code to your admin email and select **Verify and continue** to resume the pending action. Verification applies only to the current session. If the session itself expires or is revoked, sign in again.

| Section | What the administrator can do |
| --- | --- |
| Users | Search by email, display name or scorer ID. Suspend an account to sign it out everywhere and block new sign-ins. Reactivation allows a new login. The administrator cannot suspend themselves. |
| Sessions | Review active devices and expiry times. Revoke any session except the one currently being used. |
| Players | Edit the central player name and role. Match lineup snapshots keep their original names. |
| Teams | Rename a team or change its current roster using players from the same scorer. Existing competition squads remain unchanged. |
| Matches, Series, Tournaments | Search by name or ID, export results and review the permanent deletion warning. |

Suspension leaves existing spectator links available. Revoke links separately when required. CSV and Excel downloads include the entire matching list up to 5,000 rows. Narrow the search for larger reports. User exports contain email addresses. Keep downloads private.

The storage panel measures application tables and their indexes. It excludes Cloudinary files, backup files and provider quotas. The hosted dashboard shows the latest reported encrypted snapshot and restore check. Compare their snapshot timestamps to see which backup was tested. If the backup machine loses connectivity, the previous report can remain visible.

## Connect the providers

In the project root, open `.env.local` in your own editor. Preserve POSTGRES_URL, the legacy DATABASE_URL and AUTH_CODE_SECRET. Use the following five settings, replacing the placeholder values locally. Keep all secrets out of chat, version control and client code.

```dotenv
APP_URL=http://localhost:3000
RESEND_API_KEY=
RESEND_FROM=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

1. In [Resend](https://resend.com/domains), verify the sending domain. Create a sending key at [API keys](https://resend.com/api-keys). Enter the key and a sender such as `CricCore <scores@your-verified-domain.example>`. A sandbox sender may restrict delivery. Refer to the [send email API](https://resend.com/docs/api-reference/emails/send-email).
2. In [Google Cloud](https://console.cloud.google.com/auth/clients), configure the consent screen and a Web application OAuth client. Add the exact redirect URI `http://localhost:3000/api/google`. If testing is restricted, add the intended Google account as a test user. Copy the client ID and secret to the server environment. See [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).
3. Open the app at the exact APP_URL. The local build redirects 127.0.0.1 on port 3000 to localhost before sign-in. Rebuild after changing APP_URL. For a hosted deployment use the HTTPS origin and register its corresponding /api/google redirect. Restart Next.js after changing environment variables. The browser never needs the API key or OAuth secret.
4. Verify delivery with an address you control, then test sign-in, recovery and Google linking. The included browser suite uses test-only provider substitutes. It cannot confirm provider approval, DNS, delivery or your Google consent settings.

The current installation already has a random AUTH_CODE_SECRET. On a fresh setup without one, generate a separate random 32-byte key and store its 64-character hex representation in that variable. Use the same key across instances. Rotation invalidates pending codes. Missing delivery credentials block new password registrations and resets. Existing verified password accounts can still sign in.

## Using the account

- Choose **Profile → Create account**, enter your email and password, then enter the six-digit code. A new password account is created only after verification. Existing unverified accounts need a code on first sign-in.
- Codes last ten minutes and allow five wrong guesses. A newer code replaces the previous code for that action. Wait at least a minute before resending. The server rate-limits verification, recovery and login requests in PostgreSQL.
- **Forgot password?** sends a reset code for a registered address. Resetting a password invalidates active sessions. For privacy the request screen gives the same acknowledgement for unknown accounts. Check delivery settings if no email arrives.
- **Profile → Account settings** lets you update your display name and profile photo independently of player profiles. Changing email requires the current password and a code sent to the new address. It disconnects Google and ends sessions. Changing a password or unlinking Google also ends sessions.
- **Devices & history** lists active seven-day sessions and up to 20 recent successful sign-ins. Device names are estimates from the browser. Sign out one other session or all devices. An already open page may retain displayed information until it refreshes.
- **Link Google** requires your password and a matching verified Google address. An existing password account is never linked by email alone. First-time Google registration requires Gmail or a verified hosted domain. For other Google addresses, verify the email through password registration first. Google-only users can add a password via Forgot password.
- **Delete account** requires typing DELETE and confirming the current password, or an emailed code for Google-only accounts. This permanently deletes the scorer's live records, including match and competition history, players, shared links and sessions. There is no undo period. Existing snapshots can retain deleted information until rotation. Maintain separate retention controls for any exported copies.

## Legacy MySQL operations (does not back up PostgreSQL)

Run from the project root. Backups are unencrypted SQL files containing private data in the ignored `.local-mysql/backups` directory. Keep the files and their SHA-256 sidecars together. Store any off-device copies securely.

| Command | Effect |
| --- | --- |
| `npm.cmd run db:status` | Checks the project administrator account and port |
| `npm.cmd run db:backup` | Writes a fresh timestamped snapshot |
| `npm.cmd run db:verify` | Creates a new snapshot, restores it to an isolated temporary server, checks tables and removes only that temporary instance |
| `npm.cmd run db:restore -- -File ".local-mysql/backups/NAME.sql"` | Verifies a trusted snapshot and creates a separate stopped recovery database. The current database stays intact |
| `npm.cmd run db:stop` | Gracefully stops the project database |
| `npm.cmd run db:start` | Starts it again and checks for a daily backup |
| `npm.cmd run db:schedule` | Registers the Windows task on a fresh machine. Run once after setting up MySQL |

The scheduled task **CricCore local daily backup** runs at 6 PM local time under the Windows user. The PC and MySQL must be running and the user signed in. A daily check also runs when the project database starts. It skips creating a second snapshot if one already exists that day. A successful daily check rotates project-generated backups older than seven days. Manual snapshots in that directory follow the same rotation. If the machine is off, backup and rotation can be delayed.

Restore only trusted dumps. Checksums detect file changes, not malicious replacements of the dump and checksum together. Verification and recovery need a free loopback port 33308. The restore command prints the new data directory. Its sibling client.ini contains access details for that recovery instance. Review the recovered data separately before any deliberate cutover. Never overwrite a running data directory. Reconcile any account deletions and invalidate restored sessions, codes and share links before making a recovered copy available.
