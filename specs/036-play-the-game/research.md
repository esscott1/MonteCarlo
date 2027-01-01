# Research: Play the game

What was looked at in the code as it stands on `master` (after issue #189), and what was decided.

## 1. Where the trip's figures come from

- **Decision**: The game page posts the plan to the existing `POST /api/run` (99 runs) and builds the trip with `GameTrip` from the answer, picking the market with `RunStory.ranked`/`at` exactly as the Game tab does.
- **Rationale**: The Game tab already turns a finished run into years, gauges, signs and an ending (`game-trip.js`, no DOM, tested), carrying on past a shortfall (#187). Reusing it makes "the same trip, side-on and first-person" true by construction (SC-003) and gives the first phase no server work. A Free visitor's answer already has no class returns and the tax-detail rules, so the preview needs nothing new either (FR-028).
- **Change needed**: `GameTrip.build(view, market, opts)` picks the run inside; it is split into `pick` (as now) and `tripOf(view, run, opts)` so a replayed run can become a trip. `build` stays, calling both.
- **Alternatives considered**: A seeded game endpoint that returns only five runs: smaller answer, but a second definition of "the 10th percentile market" beside the results summary's.

## 2. What a decision does to the trip

- **Decision**: Replay the same market with a changed plan: `MonteCarloEngine.Replay(parameters, MarketPath)` runs one full-report run on the yearly rates of the run being driven, with the order and conversion line pinned to the pair `/api/run` reported, carrying on past a shortfall with the same rates.
- **Rationale**: `RunSimulator.Run` already takes either a `Random` or a span of returns; only the lean mode uses the span today. Giving the report mode the span is a few lines, and leaves the engine's own path untouched (every existing run bit-identical). Because a decision changes the plan only from the next January 1, the years before it come out identical (plan.md, design note 1), which is the owner's answer: "the years already driven stay as they were".
- **The rates round-trip**: `/api/run` sends each year's `rateOfReturn` as JSON numbers; .NET writes the shortest text that parses back to the same double, and JavaScript reads and writes doubles the same way, so the rates come back bit for bit. A test posts a run's own rates back and requires identical years.
- **Class returns** for the returns signs are passed along with the rates and reported as given; the engine doesn't use them.
- **Alternatives considered**: (a) Resume from saved balances at year N: the engine would need to serialize its whole state (accounts, bases, annuity shares, the IRMAA lookback), a much larger change. (b) Rerun 99 new markets with the changed plan: the player couldn't tell the decision's effect from the luck of a new market; rejected by the owner's answer.

## 3. Where decisions become plan changes

- **Decision**: On the server. The page sends the plan as set up, the market and the list of decisions (`{ year, kind, ... }`); `GameDecisions.Apply` produces the parameters to replay and the plan as driven (a `RunRequest`), which the answer carries back.
- **Rationale**: The dates and amounts are financial rules (constitution II): a claim's amount from `SocialSecurityCurve.FromClaim`, an annuity's payment from `SpiaPayoutIndex` at the age on its purchase date, the 59½ rule for a rising payment, the job's pay. One place in C#, tested, rather than a second copy in JavaScript. It also lets the replay hold what the planner's pages can't: more than seven spend changes, and a job that stops and starts.
- **The plan as driven** (FR-038) is what the answer's `planAsDriven` holds, with `leftOut` naming what it couldn't: a return to work, and spend changes past the seven events a plan holds (merged: all changes up to a year become one event per year; when there are still more than fit beside the player's own events, the latest years' changes are left out and named).

## 4. A job that stops and starts

- **Decision**: `SimulationParameters.ReturnToWork`, a list of `WorkPeriod(Start, End)` at the job's pay, empty by default; `RetirementTimeline.Build` adds their paychecks to each year's `WageMonths`.
- **Rationale**: The smallest addition that lets "go back to work at the same pay" be simulated by the real wage, payroll-tax and Roth-contribution code. Only `/api/game/drive` sets it. Empty, every run is bit-identical (a test, and `ParametersCopy`/`Scenario.Copy` copy it, as their tests require).
- **Alternatives considered**: A list of jobs on the pages: a bigger product change the issue doesn't ask for.

## 5. The plan on the page

- **Decision**: The game's plan is the saved file's `inputs` (`shared` + `runner`, version 2, field values as strings). `plan-request.js` (no DOM) converts it to the `/api/run` body and a body back to it.
- **Rationale**: The upload is then the plan with no conversion; saving is `InputsFile.build`; Thomas writes the same fields the Scenario runner's form holds, so a plan built with him opens there unchanged (SC-002). The Scenario runner builds its request from its form's DOM in `app.js` (`runRequest`, `annuityRequest`), which the game page can't load, so the conversion is new code; the browser test in design note 4 keeps the two equal.
- **Annuity payments**: a planned annuity saved without the visitor's own quote has no payment in the file; `plan-request.js` asks `GET /api/spia-rate` for it through an injected fetcher and `AnnuityPayment`, as the runner does.
- **A Free visitor's plan**: fields their tier can't change take their Free values on loading (the list and values come from `/api/me`'s `freeDefaults` and the same rules `Paywall` applies), and the note names them (`SavedInputs`' kinds).
- **Alternatives considered**: Putting the Scenario runner's whole form in the game page, hidden, and driving it: it would need `app.js`, which is the runner's whole page script.

## 6. Checking Thomas's answers

- **Decision**: Two layers. In the browser, the rules that have no-DOM modules already (`DateFields.range` for every date, `LifePhases` for the phase ages, whole non-negative numbers for money). Then `POST /api/run/check`: the plan so far (the rest at defaults) through `/api/run`'s own validation and locks, answering 204 or the same 400/403 problem; an error keyed to the field just answered is said by Thomas (`I18n.translateServerMessage`) and the question asked again.
- **Rationale**: FR-010 wants the Scenario runner's rules, and the server's are the authority the runner itself answers to. The check runs no simulation.
- **Alternatives considered**: `/api/run` with one iteration as a validator: works, but still resolves the order on 200 paths.

## 7. What Thomas asks

- **Decision**: A fixed script (`thomas-script.js`, no DOM, like `gordon-script.js`): essentials, then defaults to verify, then a summary. Each question names its tab, its file fields, its parser and its default. Exact list in [data-model.md](data-model.md).
- **Verifying a default** is a question with the default stated and two answers, "That's right" and "Change it"; changing opens that input's own question(s). The money arriving is the first default verified (the owner's example).
- **Not AI**: answers are typed into ordinary fields (a date field, a money field, a choice), not free text, so nothing needs understanding. Gordon's parsers aren't reused: Gordon is to be rewritten and is out of scope.

## 8. The first-person view and the shared player

- **Decision**: `drive.js` draws the scene as SVG in perspective: signs are placed by their distance ahead in years and scaled as they approach; the road's dashes, potholes and smoke follow the trip's position and `rough` flag. The position, speed, play/pause, the progress bar's behaviour and step mode come from `trip-player.js`, taken out of `game.js` unchanged and used by both.
- **Rationale**: The two views differ only in drawing. Sharing the player keeps speed, rewinding and reduced motion identical, and the Game tab's browser tests (unchanged, SC-008) guard the extraction.
- **Colours**: `--play-*` tokens as a light/dark pair in `styles.css`, with the test that keeps each pair identical between the media query and `data-theme`.
- **Alternatives considered**: Canvas or WebGL: no text access for screen readers or tests, and a library the repo doesn't have.

## 9. Opening the plan in the Scenario runner

- **Decision**: A shared link: `ScenarioLink.encode(request)` and `index.html#s=5.…`, opened in the same tab.
- **Rationale**: It exists, is tested, fills the form, respects the visitor's tier and runs. No new hand-off format.

## 10. Risks

| Risk | Answer |
|---|---|
| A look-ahead in the engine makes earlier years differ after a decision | `ReplayTests` across households; if one is found, that decision is applied in Core from its year instead of through the plan |
| `plan-request.js` drifts from `app.js`'s request | The equal-bodies browser test, and the field-inventory walk |
| The perspective scene is slow on a phone | Few elements (under 60 nodes in view); signs beyond three years ahead aren't drawn |
| Pull request C is too large | Split before the annuity station (plan.md) |
