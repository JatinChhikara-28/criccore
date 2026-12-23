# Scoring, competitions and statistics

[Architecture index](README.md) · [Scoring rules](../SCORING.md) · [Rating formulas](../RATINGS.md)

## From setup to a saved ball

1. [Match setup](../../lib/matchSetup.js) validates the teams, selected players and match settings. The [matches route](../../app/api/matches/route.js) saves the participating squads.
2. The [console](../../app/score/page.js) requests `/api/score?id=<matchId>`. The [scoring engine](../../lib/scoring.mjs) replays the active history to determine the batters, bowler, runs, wickets and remaining legal balls.
3. The scorer enters runs, extras and any fielding or dismissal details in the [keypad](../../app/score/Keypad.jsx). The console submits `{ id, revision, command }`.
4. The [score route](../../app/api/score/route.js) checks access and match state, validates the command by replaying history and conditionally advances the revision. It saves scoring changes, affected events and player figures in a transaction.
5. After commit, the scorer receives updated data and live listeners can refresh. Locked or abandoned matches are read-only.

## Example of a correction

With six balls per over, a team on 20/0 after 2.5 overs scores a single. The display becomes 21/0 after 3.0 overs. If the scorer corrects that delivery to a single wide with no running, the total stays 21/0 and the display returns to 2.5 overs. The batter loses the credited run and the over still needs a legal delivery.

This is why the engine replays events. Editing the total alone would leave the wrong batter figures and over state. `ScoreChange` records commands including undo and redo. The server marks superseded delivery rows as void and writes the affected sequence again. Queries for current figures exclude voided rows.

If two tabs submit revision 12, only one can advance it to 13. The other receives a conflict. Reload and inspect the last delivery before trying again.

## Competitions and career totals

[Series logic](../../lib/series.mjs) and [tournament logic](../../lib/tournament.mjs) handle fixtures and standings. [Tournament server code](../../lib/tournamentServer.js) coordinates database updates for progression. A fixture links the scheduled pairing to its scored match.

[PlayerRecords](../../app/stats/PlayerRecords.jsx) selects the scorer's finished matches. [Statistics](../../lib/statistics.mjs) builds performances and [ratings](../../lib/ratings.mjs) computes discipline scores on a 0–1000 scale. Career figures exclude Super Overs, abandoned matches and voided deliveries. Team, date, format and competition filters change both the statistics and the pool of players being ranked.

If a match appears in the archive but seems missing from a profile, check the match status, selected player ID, scheduled date and active filters.
