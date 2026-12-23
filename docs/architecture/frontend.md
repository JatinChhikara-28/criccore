# Frontend

[Architecture index](README.md) · [Backend](backend.md)

Next.js App Router maps each `app/**/page.js` file to a URL. The [root layout](../../app/layout.js) loads the fonts, global CSS and theme provider. Shared controls live in [Components](../../Components), while route-specific controls sit beside their pages.

## Find a screen

| URL | Entry point and responsibilities |
| --- | --- |
| `/` | [Overview](../../app/page.js) brings together navigation, dashboard panels and match creation. Start with [MatchForm](../../Components/MatchForm.jsx) for setup fields. |
| `/library` | [Library](../../app/library/page.js) handles the scorer's players and teams. [Account](../../app/library/Account.jsx) contains account controls. |
| `/matches` | [Archive](../../app/matches/page.js) lists saved fixtures and scores. |
| `/score?id=<matchId>` | [Console](../../app/score/page.js) loads the match and coordinates the keypad, scorecard and sharing controls. |
| `/watch#<token>` | [Viewer](../../app/watch/page.js) follows a single shared match. |
| `/series` and `/tournaments` | [Series](../../app/series/page.js) and [tournaments](../../app/tournaments/page.js) share the [competition screen](../../app/series/CompetitionPage.jsx). |
| `/stats` and `/rankings` | [PlayerRecords](../../app/stats/PlayerRecords.jsx) loads finished matches on the server. [Statistics](../../app/stats/Statistics.jsx) presents the filtered records and rankings. |

## How state moves

On the scoring screen, [Keypad](../../app/score/Keypad.jsx) collects the delivery details. The console sends a command, disables further submissions while saving and replaces its match data on success. React recalculates the visible innings with `replay(match, balls)`. [Scorecard](../../app/score/Scorecard.jsx) displays the figures.

A failed connection can leave the browser unsure whether a save succeeded. The console blocks another submission until reload. Check the latest ball before entering it again.

## Where to change the design

- [Global CSS](../../app/globals.css) and [dashboard CSS](../../app/dashboard.css) define shared typography, colors and surfaces. [Scoring CSS](../../app/score/score.css) controls the console layout.
- The layout loads Instrument Sans for body text, Instrument Serif for italic accents and Geist Mono for labels.
- [ThemeSwitch](../../Components/ThemeSwitch.jsx) uses `next-themes`. Light is the default and the saved preference uses `criccore-theme`. Check both themes when changing contrast.
- [Navbar](../../Components/Navbar.jsx) contains the shared brand and navigation. Check narrow screens after changing menu labels.
