# How CricCore works

CricCore runs its React interface and server routes in one Next.js application. Each scorer owns a library of players, teams and competitions. A spectator link opens a read-only view of one match.

| Guide | What you can trace |
| --- | --- |
| [Frontend](frontend.md) | Pages, shared components, themes and browser state |
| [Backend](backend.md) | API inputs, access checks, transactions and live streams |
| [Database](database.md) | Player identity, match snapshots, PostgreSQL environments and backups |
| [Scoring and statistics](scoring.md) | A delivery from the keypad to the scorecard and rankings |
| [Authentication](authentication.md) | Passwords, verification codes, Google, sessions and avatars |
| [Deployment](deployment.md) | Local development, temporary sharing and the Linux pilot |
| [Testing](testing.md) | Which checks to run and where to investigate failures |

## Follow a delivery

```mermaid
sequenceDiagram
    participant S as Scorer
    participant A as Next.js
    participant D as PostgreSQL
    participant V as Viewer
    V->>A: Open authorized live stream
    S->>A: POST /api/score with match ID, revision and command
    A->>D: Check ownership and read history
    A->>A: Replay and validate the change
    A->>D: Save only if revision still matches
    alt Saved
        D-->>A: Commit new revision
        A-->>S: Updated match and ball history
        A-->>V: Stream updated score
    else Revision changed
        A-->>S: 409 conflict, reload match
    end
```

For a first run, follow the [project setup](../../README.md). For a worked example of a correction, start with [scoring](scoring.md).
