# Statistics and rankings

## Reading a profile

The Stats and Rankings pages use finished matches for the signed-in scorer, ordered by scheduled match date and then match ID. Super Overs, voided deliveries and abandoned fixtures are excluded. Team filters use the team represented in the fixture. With no team filter, a central player profile combines appearances across teams. Format, competition and inclusive local date filters narrow both the sample and the ranking pool. Selecting a series clears the tournament selector and vice versa.

Select a discipline and a player, then choose a second player to compare. Switch between per-match and cumulative totals. A chart bar selects the match and the arrow opens its scorecard. The latest five list is newest first. An asterisk marks an unbeaten score. A dash means a missing record or undefined rate.

| Metric | Calculation |
| --- | --- |
| Matches | Completed appearances, even if the player did not bat or bowl |
| Batting average | Runs divided by dismissals |
| Strike rate | 100 × runs divided by balls faced |
| Fifties and hundreds | Scores of 50–99 and 100 or more respectively |
| Batting dot % | Balls faced with no bat runs divided by balls faced, as a percentage |
| Bowling average and strike rate | Runs conceded per wicket and legal balls per wicket |
| Economy | Runs charged to the bowler divided by overs bowled |
| Overs | Full overs plus remaining balls after the dot. Mixed over lengths show the decimal sum of each match's legal balls divided by its over size, marked eq |
| Bowling dot % | Legal deliveries with no team runs divided by legal deliveries, as a percentage |
| Maiden | Full over with no runs charged to the bowler. Byes and leg byes do not break a maiden |
| Best figures | Most wickets, then fewest conceded |
| Catch efficiency | 100 × catches / (catches + drops) |
| Overall efficiency | 100 × (catches + run-outs) / (catches + run-outs + drops) |

## Rating formula

CricCore uses a custom 0–1,000 scale. These thresholds are product choices, independent of official international rankings. The implementation lives in [ratings.mjs](../lib/ratings.mjs).

For every eligible performance, define **cap(x)** as x limited to the interval from 0 to 1. Use one regulation performance per match for each relevant discipline.

- **Batting** uses 60% × cap(runs / 50) plus 40% × cap(strike rate / 180) × cap(balls faced / 10). A zero-ball dismissal counts. Unused batters and unbeaten zero-ball zeros are skipped.
- **Bowling** uses 60% × cap(wickets / 3) plus 40% × cap((12 − economy₆) / 8) × cap(legal balls / 12). Economy₆ is six times runs conceded divided by legal balls, with a minimum denominator of one. Rating economy is standardized to six balls even when the match uses custom overs. Only players who bowled qualify.
- **Fielding** takes successes as catches plus run-outs. It uses 60% × cap(successes / 3) plus 40% × successes / (successes + drops). A match with no recorded chances is skipped.
- **All-rounder** requires both a batting and a bowling performance, which can occur in separate matches. Combine each of the first three component values below using the square root of their product. Count experience once.

| Component | Maximum | Calculation |
| --- | ---: | --- |
| Career | 400 | 400 × mean performance |
| Recent form | 400 | 400 × mean of the last five eligible performances, or all if fewer |
| Consistency | 100 | 100 × cap(mean − population standard deviation) × cap((number of performances − 1) / 4) |
| Experience | 100 | Five points per completed appearance up to 20 matches |

Add the unrounded components and round once to the nearest integer. For example, five identical batting scores of 60 from 30 balls each produce a performance of 1 each time. Career and recent form each contribute 400, consistency adds 100 and experience adds 25, giving **925**.

A player with an eligible performance receives a provisional score until five completed appearances in the chosen scope. Numbered positions then begin. Equal rounded scores share a position, so two players tied for first are followed by third place. Movement compares the current table with the table immediately before the latest included fixture. Select a history bar to see that match's component values.

The tables are derived from stored match records. Undoing a finish removes the match from the sample. Correcting an older result rebuilds the subsequent history. The live update stream refreshes open Stats and Rankings pages when the completed match count or revision changes.

[Scoring guide](SCORING.md) · [Setup and maintenance](../README.md)
