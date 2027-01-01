# Implementation Plan: Play the game, a first-person drive through your plan

**Branch**: `feature/190-play-the-game` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/036-play-the-game/spec.md` (issue #190)

## Summary

A new page, `play.html`, reached from a third tile on the splash page. It has two steps: set up a plan (upload a saved inputs file, or answer Thomas at the bank e-Virtuant), then drive one simulated market of it, seen through the windshield. Plus and Pro (`game`) get the whole game; everyone else a three-year preview.

The approach, in one line per part:

- **The plan is the saved inputs file's own shape** (`inputs-file.js`, version 2). An upload is the plan; Thomas's answers write the same fields; saving is the existing file. One new module without DOM, `plan-request.js`, turns it into the Scenario runner's request and back.
- **The trip is the Game tab's trip** (`game-trip.js`), from the same `/api/run` results, picked by the same ranking. The first phase adds no server code.
- **The view is new** (`drive.js`, plain SVG in perspective), but the player under it (position, speed, play and pause, the progress bar, step mode) is taken out of `game.js` into `trip-player.js` and shared, so the two views of a trip can't drift.
- **A decision replays the same market with a changed plan.** Core gets one new capability, a full-report run on given yearly returns with the order and conversion line pinned (`MonteCarloEngine.Replay`), and a job that can stop and start (`SimulationParameters.ReturnToWork`). `POST /api/game/drive` applies the decisions to the plan on the server, replays, and hands back the run and the plan as driven. Tests require every year before a decision to be identical.
- **Three pull requests**, each leaving a working game: A the tile, upload, drive and preview (stories 1-2); B Thomas (story 3); C the decisions (stories 4-7).

## Technical Context

**Language/Version**: C# on .NET 10 (Core, Web); plain JavaScript in the browser (no framework, no build step)

**Primary Dependencies**: ASP.NET Core minimal API; the existing page scripts (`i18n.js`, `theme.js`, `paywall.js`, `inputs-file.js`, `date-fields.js`, `life-phases.js`, `run-story.js`, `game-trip.js`, `scenario-link.js`, `annuity-payment.js`); no new package

**Storage**: none on the server. The browser keeps the plan for the tab's session (`sessionStorage`, key `playPlan`)

**Testing**: xUnit (`dotnet test MonteCarlo.sln`), Node's test runner for the modules without DOM (`tools/*/*.test.mjs`), Playwright in `tests/browser/`

**Target Platform**: the Azure Web App (Linux); current Chromium, Firefox and Safari, phone and desktop widths

**Project Type**: web application (static pages over a minimal API and a simulation library)

**Performance Goals**: on the road within 30 seconds of choosing the tile with a file (SC-001); the next year ready within 2 seconds of a decision (SC-005; a replay is one run, far under that); the scene redraws at the display's frame rate on the owner's machine

**Constraints**: every figure comes from Core (constitution II); English and Spanish, light and dark, reduced motion, keyboard (FR-004, FR-023, FR-024); the server enforces the `game` lock (constitution V); nothing stored or sent beyond the plan and decisions (FR-040); existing results bit-identical (FR-039)

**Scale/Scope**: 1 new page, about 9 new scripts, 2 new endpoints, 2 additions to Core, about 150 new translated strings; three pull requests

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan meets it |
|---|---|
| I. The goal decides | No model choice changes. The replay pins the order and conversion line the engine already picked for the plan, so a decision is never a chance to pick another. No lab rerun. |
| II. One engine | The browser works out nothing financial. Decisions become plan changes on the server (`GameDecisions`), Social Security amounts come from `SocialSecurityCurve.FromClaim`, annuity payments from `SpiaPayoutIndex`, every year from `RunSimulator`. Core's two additions leave every existing run bit-identical (tests). |
| III. Tested before it ships | Core, Web and Node tests for each new piece; browser flows in `tests/browser/flows/play-*.spec.js`; a guard that Thomas covers every input of the file. Each pull request runs the whole fast set. |
| IV. English and Spanish | Every string has a `play.*` key with its Spanish; `play.js`, `drive.js`, `play-scenes.js`, `thomas.js` join the i18n test's `SCRIPTS`; the review sheet is regenerated. Thomas's server-side errors go through `I18n.translateServerMessage`, as the runner's do. |
| V. Paid features in one place | The game is the existing `game` feature (`Paywall.can('game')`, `access.Can(Features.Game)`). `/api/game/drive` refuses without it (403). The preview is built from the Free `/api/run` response, which already carries no class returns. The plan's inputs stay under their own features' locks, enforced by `/api/run` and `/api/run/check` as today. |

Records: no prices, secrets or personal data. The mockups' numbers are placeholders; the example birthdate in them is the one the repo's own docs use.

**Result**: passes, before and after design. Nothing for Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/036-play-the-game/
├── spec.md
├── plan.md              # this file
├── research.md          # the decisions behind the approach
├── data-model.md        # plan, question, trip, decision, replay
├── quickstart.md        # how to check each phase by hand and by test
├── contracts/
│   ├── game-drive.md    # POST /api/game/drive
│   ├── run-check.md     # POST /api/run/check
│   └── play-page.md     # the page's states, ids and data attributes the tests read
├── mockups/             # the owner's five pictures, their markup and README
├── checklists/requirements.md
└── tasks.md             # from /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── MonteCarloEngine.cs          # + Replay(parameters, MarketPath): one full-report run on given returns   [C]
├── RunSimulator.cs              # + the report mode of the returns-given loop, carrying on with them       [C]
├── MarketPath.cs                # new: the yearly rates (and class returns to report), the pinned pair     [C]
├── SimulationParameters.cs      # + ReturnToWork (empty by default)                                        [C]
├── WorkPeriod.cs                # new: (Start, End) at the job's pay                                       [C]
└── RetirementTimeline.cs        # paychecks of the extra periods                                           [C]

MonteCarloSimulation.Optimizer/ParametersCopy.cs, MonteCarloSimulation.StrategyLab/Scenario.cs
                                 # copy ReturnToWork (their tests require it)                               [C]

MonteCarloSimulation.Web/
├── Program.cs                   # maps the two endpoints
├── RunCheckEndpoint.cs          # new: POST /api/run/check, /api/run's 400s and 403s without running       [B]
├── GameEndpoints.cs             # new: POST /api/game/drive                                                [C]
├── GameDriveRequest.cs          # new: the plan, the market, the decisions; validation                     [C]
├── GameDecisions.cs             # new: decisions -> the plan as driven (parameters and a RunRequest)       [C]
└── wwwroot/
    ├── splash.html              # the third tile (and paywall.js for its badge)                            [A]
    ├── play.html                # new: the page (header, bank, desk, road)                                 [A]
    ├── play.js                  # new: the page's steps, upload, markets, endings, hand-off               [A]
    ├── plan-request.js          # new, no DOM: file inputs <-> RunRequest                                  [A]
    ├── social-security-shape.js # new, no DOM: app.js's ssShareOnDate, moved so both pages use it          [B]
    ├── trip-player.js           # new, no drawing: the player taken out of game.js                         [A]
    ├── game.js                  # uses trip-player.js; behaviour unchanged                                 [A]
    ├── game-trip.js             # build() split so a given run can be turned into a trip                   [A]
    ├── drive.js                 # new: the windshield, mirror, dashboard (SVG)                             [A]
    ├── play-scenes.js           # new: the bank outside and the desk (SVG)                                 [A: outside; B: desk]
    ├── thomas-script.js         # new, no DOM: the questions, their order, what each fills                 [B]
    ├── thomas.js                # new: the interview on the page                                           [B]
    ├── drive-decisions.js       # new, no DOM: which offers are open in a year, the decisions list         [C]
    ├── styles.css               # the tile, the page, --play-* colour pairs
    └── i18n/en.json, es.json    # play.* keys

MonteCarloSimulation.Core.Tests/        ReplayTests.cs, ReturnToWorkTests.cs                                [C]
MonteCarloSimulation.Web.Tests/         PagesTests (splash tile, play.html), RunCheckTests [B], GameDriveTests [C]
tools/plan-request/, tools/trip-player/, tools/thomas-script/, tools/drive-decisions/   *.test.mjs
tests/browser/flows/                    play-drive.spec.js, play-preview.spec.js [A], play-thomas.spec.js [B],
                                        play-decisions.spec.js [C]
tests/browser/support/                  fixtures: play.html joins the pages a worker loads first
CLAUDE.md, README.md                    the page, the endpoints, the modules; amended in each pull request
docs/i18n-review.csv                    regenerated
```

`[A]`, `[B]`, `[C]` name the pull request a file first appears in.

**Structure Decision**: the repo's existing shape. Page logic is split as elsewhere: modules without DOM (`plan-request.js`, `thomas-script.js`, `drive-decisions.js`, `trip-player.js`) hold the rules and are tested in Node; the drawing and text live in the page scripts and are tested in the browser.

## The three pull requests

All three come from this one branch's spec and close nothing until the last: A and B end `Part of #190`, C ends `Closes #190`. After A merges, B's branch (`feature/190-play-the-game-thomas`) starts from `master`, and C's likewise, so none is stacked.

| | Stories | Adds | Hidden until later |
|---|---|---|---|
| **A** | 1, 2 | Splash tile; `play.html` with the bank outside and the upload; the first-person drive; five markets; endings; save and open in the Scenario runner; the Free preview | "Go inside"; an Optimizer file (it needs Thomas's two questions: refused with a line saying to save from the Scenario runner); every decision control |
| **B** | 3 | Thomas: the desk, the essentials, verifying the defaults, the summary; `/api/run/check`; Optimizer files | Decision controls |
| **C** | 4-7 | `Replay` and `ReturnToWork` in Core; `/api/game/drive`; − and +, the ramps, the Social Security turn, the annuity station; the ending's comparison; the plan as driven | nothing |

C may be opened as two pull requests (spend, work and Social Security; then the annuity station) if its review is too large; the tasks keep the station last so the split is clean.

## Design notes the tasks rely on

1. **Why a replay of the whole path is safe.** A decision made in calendar year Y changes the plan only from January 1 of Y+1 (a spend change's event date, the job's last day December 31 of Y, a claim on the birthday in Y+1, a purchase dated January 1 of Y+1). With the returns and the (order, conversion line) pair fixed, a year's figures depend only on the years before it and on that year's own plan, so years up to Y come out the same. The one look-ahead in the engine, `BridgeNeed`, is read only by a conversion-tax rule the app doesn't use. `ReplayTests` requires the equality, year by year, for every kind of decision on households with conversions, a job, planned annuities and a shortfall.
2. **A replay with no decisions equals the run it came from**, later years included (their returns are replayed too), which is how `ReplayTests` proves the replay loop is the engine's own.
3. **The market's rank never changes** (spec, Assumptions): the five markets are the five runs picked from the first `/api/run` answer; a decision replays that run's returns.
4. **The request the game builds must be the request the Scenario runner builds** for the same file. `plan-request.js` is new code beside `app.js`'s `runRequest()`, so a browser test loads each example file into both pages and requires the two `/api/run` bodies to be equal, and walks the runner's field inventory the same way.
5. **Thomas must not fall behind the inputs.** `thomas-script.test.mjs` fails when a field of the file's `shared` or `runner` part is neither asked, verified, nor listed as deliberately left at its default, so a new input fails CI until Thomas knows about it (as the field inventory does for the pages).
6. **Time** comes from `requestAnimationFrame` stamps through `trip-player.js`, never `Date`, and the browser tests drive the game in step mode, as the Game tab's do.

## Complexity Tracking

No constitution violations to justify.
