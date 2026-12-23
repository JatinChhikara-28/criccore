# Scoring with CricCore

## Before the toss

1. Use **Profile** to register or sign in. Create one central profile for each player, then add it to every team they represent. Use the player ID to distinguish namesakes. Optional JPEG, PNG or WebP photos up to 2 MB become square WebP avatars.
2. Choose **Match → New match**. Use two different teams with at least two players each. Unequal team sizes are supported. A player cannot appear on both sides. For existing teams, manage roster additions in the library.
3. Pick T5, T10, T20, ODI or Custom. Check the number of overs, balls per over, wide and no-ball penalties, free hits, last man standing and the individual bowling limit. Each side must be able to bowl the full innings within the limit.
4. Record the toss manually or use the virtual toss. Save the fixture and start scoring. Match history retains the names recorded at setup. Career totals follow central player IDs.

## Match awards and ducks

Open a finished scorecard and choose **Manage awards**. Player of the Match appears automatically. Select a different eligible player or return to Automatic, then choose **Save awards**. The optional Suar of the Match is off by default. Only enable it when the group agrees, since everyone with the spectator link can see it. Uncheck it and save to remove it.

The [award calculation](../lib/awards.mjs) uses both regulation innings. A player qualifies by facing a ball, being dismissed, bowling a delivery or recording a fielding event.

| Contribution | Points |
| --- | --- |
| Batting | Runs + 1 per four + 2 per six − 10 for a duck |
| Batting pace | Half the difference between runs and balls faced |
| Bowling | 25 per wicket + 10 per maiden + legal balls bowled − runs conceded |
| Fielding | 8 per catch + 10 per run-out − 8 per drop |

The highest total wins Player of the Match. For the optional award, the lowest points per opportunity among the remaining players wins. Opportunities are balls faced, legal balls bowled and fielding events. A zero-ball dismissal or a bowling spell with only illegal deliveries counts as one opportunity in that discipline. Ties for the optional award use the lower total, then both awards use the lower player ID for any remaining tie.

Changing a delivery or using undo or redo resets manual picks and disables the optional award. Saving awards leaves delivery undo history intact. The profile counts Player of the Match, ducks and golden ducks within the selected filters. A duck requires a dismissal on zero. A golden duck is a duck with one ball faced. Both use the same duck illustration.

## Record deliveries

Choose the striker, non-striker and bowler when prompted. Player selections persist with the next delivery. A run button in quick mode saves immediately. For multiple outcomes, choose **Combine outcomes** or the extra first, then set the runs and confirm.

| Event | What to enter |
| --- | --- |
| Dot or normal runs | Tap 0–6. Four and six bat runs count as boundaries unless a run-out is recorded. |
| Wide | Choose Wide and enter any runs beyond the configured penalty. Two extra runs with a one-run penalty add three wides. |
| No-ball | Choose No-ball and enter additional runs. Select Bye or Leg bye as needed. Only runs credited to the bat go to the batter. |
| Bye or leg bye | Select the extra and a positive number of runs. These runs go to the team and do not count against the bowler. |
| Dropped catch | Choose Dropped, identify the fielder and confirm the runs. A drop can accompany bat runs. |
| Caught, bowled, LBW or hit wicket | Select the dismissal. Choose the catcher for a catch. The bowler receives the wicket. |
| Run-out | Select the departing batter and fielder. Enter completed runs only. The bowler receives no wicket. |
| Retired out or hurt | Record separately from a delivery. Retired out ends the innings for that batter. A hurt batter can return when a new batter is needed. |

Only legal deliveries use an over slot. A no-ball counts as a ball faced, a wide does not. Odd completed runs change ends. The scorer swaps ends again at the end of an over. With free hits enabled, a no-ball gives a free hit that carries through further illegal deliveries. Select a new bowler when prompted. Consecutive overs are prevented when another eligible bowler is available.

## Correct a score

- **Undo** reverses the last change. **Redo** restores it until a new edit starts another sequence. The pencil in delivery history lets you correct an outcome. If a correction invalidates a later player selection, undo the later deliveries first.
- If another scorer changed the match or the network interrupted a save, use **Reload score** and inspect delivery history before entering the ball again. A server commit can succeed even when the response is lost. There is no offline scoring queue.
- Check **My matches** for dates, regulation scores and results. Open the scorecard for innings details, partnerships, wickets and the delivery log.

## Competitions

Create a series or tournament from the dashboard. Select teams and squads, then review fixture numbers, match formats, dates, overs and venues. Set the playing lineup and toss before opening scoring for each fixture.

The default league awards two points for a win, one for a tie or abandonment and zero for a loss. Check the configured points before saving. Net run rate subtracts aggregate runs conceded per over from aggregate runs scored per over. An all-out team uses its full allocation. Super Overs are excluded. Competition performance awards use one point per run, 25 per wicket and 10 per catch or run-out.

Tournaments support groups, round robin, double round robin and knockout. Group draws can be manual, shuffled or seeded. Tiebreak priorities apply to tied teams, with initial seed as the final fallback. Classic knockout can give byes to higher seeds. Page playoffs require four qualifiers. The first qualifier's winner goes to the final. Its loser meets the eliminator winner for the remaining place.

**Review results before advancing.** Advancing locks previous results and creates the next stage. Abandonment closes scoring permanently where offered. Knockout fixtures require a result.

When enabled, tied scores trigger a Super Over. Knockout ties always use this rule. Each side gets one configured over, ending earlier after two wickets, insufficient remaining batters or a successful chase. The team batting second starts the next round. Another tie repeats the process, up to 126 rounds. CricCore does not enforce competition-specific bans on reusing particular players across Super Overs.

## Spectators

Use **Create spectator link** to reveal the URL and QR code. Anyone with the link can see player names, scores and commentary for that match. The viewer cannot score. Revoke access when finished. Replacing the link invalidates the old one. The original token is held in the creating tab's session storage. An active link can still be revoked if the token is no longer available.

[Statistics and ratings](RATINGS.md) · [Setup and maintenance](../README.md)
