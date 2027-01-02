# Implementation Plan: Play the game: start fresh, and launch from the planner pages

**Branch**: `feature/200-game-start-fresh` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/040-game-start-fresh/spec.md`

## Summary

The game gets a **Start a new plan** button, above the bank and the desk whenever it holds a plan or an interview and by the driving controls on the road, which asks and then clears everything. The Scenario runner and the Spending Optimizer each get a **Play the game** button. It writes the page's inputs in the saved inputs file's own format and opens the game in a new tab, which takes them exactly as it takes an uploaded file. With a recommendation that still matches the page, the Optimizer's button sends the whole recommended plan as a Scenario runner file; otherwise it sends the Optimizer's own file, which already makes Thomas ask the two questions.

Browser-only work: no change to the engine, the endpoints or the file format.

## Technical Context

**Language/Version**: Vanilla JavaScript, HTML and CSS with no build step; C# on .NET 10 for the page tests only

**Primary Dependencies**: None new. Reuses `inputs-file.js`, `plan-request.js`, `thomas-script.js`, `paywall.js`, `i18n.js`

**Storage**: The tab's `sessionStorage` only: `playPlan` (today's) and `playLaunch` (new, gone as soon as the game reads it)

**Testing**: Node tests (`tools/game-launch/`), Playwright (`tests/browser/flows/`), `PagesTests`, the i18n test

**Target Platform**: Current desktop and mobile browsers; the browser tests run in Chromium

**Project Type**: Web application (static pages on an ASP.NET Core minimal API)

**Performance Goals**: The button adds no request and no wait of its own; the game then loads and runs as after an upload

**Constraints**: Nothing new is sent to or stored on the server; the new tab must open within the visitor's click, or browsers block it

**Scale/Scope**: Three pages, one new script, about a dozen new strings in two languages

## Constitution Check

| Principle | Result |
|---|---|
| I. The goal decides | Pass. No model choice changes; the recommended plan is passed on whole, so its spend keeps the annuities and mix it was found with |
| II. One engine | Pass. No financial math is added; the new script only rearranges values |
| III. Tested before it ships | Pass. New behaviour has Node and browser tests that stay in the repo |
| IV. English and Spanish | Pass. Every new string has both, and the review sheet is regenerated |
| V. Paid features in one place | Pass. The game already limits a plan to the visitor's tier and the server checks it; the buttons unlock nothing |

Checked again after the design: no change, and no violations to justify.

## Design

1. **Start a new plan** (`play.html`, `play.js`): `#play-new-plan` beside `#play-note`, above the bank and the desk, hidden while the game holds nothing; `#road-clear-plan` beside Start this trip over on the road. They and the ending's `#road-new-plan` all call `newPlan()`, which pauses a playing trip, asks, and resumes if the player declines. Start over becomes "Start this trip over", and its question says the plan stays.
2. **The launch** (new `game-launch.js`, `window.GameLaunch`, no text): `open()` puts the launch in this tab's session, opens the game within the click, then removes its own copy; the new tab starts with a copy of the session. `take()`, on the game page, reads and removes it. `recommended()` turns a recommendation into a Scenario runner plan. See [contracts/game-launch.md](contracts/game-launch.md).
3. **The game's start** (`play.js`): a launch is looked for before the kept plan. One that arrives replaces whatever session was copied. One that was expected but didn't arrive says so at the bank and never shows an older plan.
4. **Scenario runner** (`index.html`, `app.js`): `#play-game` in `.withdrawal-focus`, using the same `read` that Save inputs uses.
5. **Spending Optimizer** (`optimal.html`, `optimal.js`): `#play-game` in `.submit-row`. The recommendation counts when it's complete and `readRequest()` equals `lastRequest`.

## Project Structure

### Documentation (this feature)

```text
specs/040-game-start-fresh/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/game-launch.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Web/wwwroot/
├── game-launch.js          # new
├── play.html, play.js      # the button, taking a launch, the notes
├── index.html, app.js      # Play the game
├── optimal.html, optimal.js
├── styles.css
└── i18n/en.json, i18n/es.json
MonteCarloSimulation.Web.Tests/PagesTests.cs
tools/game-launch/game-launch.test.mjs          # new
tests/browser/flows/play-start-fresh.spec.js    # new
tests/browser/flows/play-launch.spec.js         # new
docs/i18n-review.csv, CLAUDE.md, README.md
```

**Structure Decision**: The launch is its own small script because three pages share it and its conversion can be tested without a browser.

## Complexity Tracking

No violations.
