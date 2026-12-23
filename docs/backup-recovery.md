# Production PostgreSQL recovery

The Windows task **CricCore Supabase encrypted backup** runs daily at 19:00 local time under the signed-in Windows user. It requests a missed run when available and retries failures twice at 30-minute intervals. Keep the workstation online, the project at its registered location, Node installed and the credentials available. Check the last result in Task Scheduler. Only a result of zero indicates success.

Run `npm run pg:backup` to create a snapshot manually. The job uses pg_dump 17 and certificate-verified TLS against the Mumbai session pooler. It exports only the criccore application schema, omitting data for sessions, email challenges, backup status and rate limits. It does not back up Cloudinary image files, Supabase service configuration, role passwords or grants.

The hosted admin dashboard reads the last reported snapshot and restore test from the private `BackupStatus` table. The Windows job sends only the operation, snapshot time, completion time and outcome. A machine or network outage can prevent reporting. Check the timestamps and Task Scheduler before relying on an older result.

The script encrypts the compressed stream with AES-256-GCM and verifies the authentication tag before publishing a .pgenc file. Incomplete .partial files are never selected for recovery. Snapshots are retained until deliberately removed. Monitor disk space and privacy retention requirements.

The Windows profile under `%LOCALAPPDATA%\CricCore\postgres17` contains the snapshots folder and the separate backup.key file. The key is a raw secret protected by the directory permissions. Store an independent secure copy of the key separately from off-device encrypted backups. Losing the key prevents recovery. An administrator or a process running as this user can read it. This workstation alone does not protect against device loss.

## Verify without touching production

Run `npm run pg:verify` with the latest snapshot, or `npm run pg:verify -- FILENAME.pgenc` for an earlier snapshot. On Sundays the scheduled job performs the same check after backup. It authenticates the file, starts the local PostgreSQL service if needed, creates a randomly named local recovery database, restores the schema and checks table and temporary-record counts. It then drops only that new recovery database.

## Actual recovery

Pause writes and preserve the current database first. Verify the selected file and prepare a separate recovery target. The automated verification command is intentionally disposable. For a persistent recovery, adapt the restore step to retain the isolated database, reconcile rows and sequence values, and reapply private-schema permissions in a separate project. Confirm account access, scoring and live links before changing the production connection. Revoke any restored links that should no longer be valid and reconcile account deletions since the snapshot. Never restore directly over the live database.
