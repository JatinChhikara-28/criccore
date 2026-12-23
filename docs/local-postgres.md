# CricCore local PostgreSQL

This installation runs PostgreSQL 17 on Windows as the manual-start
`CricCorePostgres17` service. It uses `127.0.0.1:55432` and database
`criccore`. The converted Next.js build reads POSTGRES_URL from its server
environment. The original MySQL instance and its accounts remain separate
until the data import is approved. Use `criccore_test` for fixtures only.

## Starting the database

Run `npm run pg:start` to start the service and check the application login.
The same check runs before `npm run dev`, `npm start` and `npm run share`
on a configured Windows workstation. The service stays running when Next.js
exits so other tools can keep using it. Stop it in Windows Services if needed.
Run `npm run db:generate` and `npm run db:migrate` for PostgreSQL.
The legacy backup, restore, status, start and stop commands still target MySQL.

## Inspecting data

- Run `npm run pg:studio` to open Prisma Studio on port 5555. Stop it with
  Ctrl+C. Keep Studio local and out of public tunnels.
- Run `npm run pg:dbeaver` to launch DBeaver with a temporary PostgreSQL
  connection. DBeaver may prompt for the PostgreSQL driver and a password.
  For a saved connection, choose PostgreSQL, host `127.0.0.1`, port `55432`,
  database `criccore`, and user `criccore_app`.

The Windows user profile holds the local settings in
`%LOCALAPPDATA%\CricCore\postgres17\local.env`. Use the password between
`criccore_app:` and `@127.0.0.1` in POSTGRES_URL for DBeaver. Reserve
POSTGRES_MIGRATION_URL for schema changes. The separate admin.txt file
contains the PostgreSQL administrator password. These are plaintext secrets
in an access-controlled directory. Keep them out of chat, Git and cloud settings.
