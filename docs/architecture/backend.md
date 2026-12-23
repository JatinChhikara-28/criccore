# Backend

[Architecture index](README.md) · [Database](database.md)

Next.js route handlers under [app/api](../../app/api) serve browser requests. Server components can also read PostgreSQL directly through [the database client](../../lib/db.js). For example, [PlayerRecords](../../app/stats/PlayerRecords.jsx) checks the session and queries finished matches without a separate stats API.

## Route map

| Route | Methods | Responsibility |
| --- | --- | --- |
| [`/api/admin`](../../app/api/admin/route.js) | GET, POST | Check administrator access, list records, review affected rows, issue a scoped email code and permanently delete in a transaction. See [admin configuration](../ACCOUNTS.md). |
| [`/api/library`](../../app/api/library/route.js) | GET, POST | Load the signed-in library and handle form actions for accounts, players and teams. |
| [`/api/account`](../../app/api/account/route.js) | GET, POST | List sessions and login events, manage credentials and revoke sessions. |
| [`/api/google`](../../app/api/google/route.js) | POST, GET | Start Google sign-in or linking, then process the callback. |
| [`/api/avatar`](../../app/api/avatar/route.js) | GET | Check ownership and return an image by ID. |
| [`/api/matches`](../../app/api/matches/route.js) | GET, POST | Read the archive and available squads or create a match snapshot. |
| [`/api/series`](../../app/api/series/route.js) | GET, POST | Manage series and tournaments, including fixtures and progression. Use `?kind=tournament` for the tournament list. |
| [`/api/score`](../../app/api/score/route.js) | GET, POST | Load one match by ID or submit a versioned scoring command. |
| [`/api/share`](../../app/api/share/route.js) | POST | Check, create, replace or revoke a spectator link. |
| [`/api/live`](../../app/api/live/route.js) | GET | Stream updates for a scorer or an authorized spectator. |

## Trace a write

The series handler compares the browser origin with the request host, resolves the scorer from the session and parses the JSON action. It passes the scorer ID into the creation or update logic. Zod checks the submitted fields. Related writes run in one Prisma transaction. After it succeeds, `notify(user.id)` tells connected listeners to refresh.

For a new field, follow the form, request parser, validation, database write and read response in that order. Check the request format first. Library actions use form data, while score commands use JSON.

## Live updates

[useLive](../../lib/useLive.js) consumes a server-sent event stream. [Live notifications](../../lib/live.js) wake listeners in the current server process. Periodic database checks catch changes made elsewhere. A proxy that buffers the stream can delay updates even when the database save succeeded.

When debugging, check the write response first. A `401` can mean the session expired, a `403` can indicate an origin mismatch and a `409` can signal a conflicting edit. If the saved score appears after refresh but viewers lag, inspect the live connection and [proxy settings](deployment.md).
