# Implementation Plan: Let the Optimizer aim for a survival range the user chooses

**Branch**: `feature/126-survival-target` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/009-survival-target/spec.md`

## Summary

The Optimizer reads three spends off each claiming age's sorted break-evens at fixed fractions (0.85, 0.825, 0.80). This feature makes those fractions a value of the request: a `SurvivalRange` (whole percents, 50-99, minimum below maximum, 80-85 by default) on `OptimizationInputs`, whose `High`, `Midpoint` and `Low` are `max / 100`, `(min + max) / 200` and `min / 100`. For 80 and 85 these are exactly today's doubles, so everything at the default is bit-identical. Every other decision (the per-age candidate probe, the purchase screens' probe, the finalists, the recommended age, the verified survival) already judges at `SpendAtMidpoint` and so follows the range with no further change. `/api/optimal` takes `survivalMin`/`survivalMax` (both or neither), validates them (a keyed 400), refuses a Free visitor's non-default range (a keyed 403, `optimizer-full`), and passes the range on. The Optimal page adds the two fields beside Simulated markets, words its introduction, hint, card, note and table headings from the range, and hands the range to the Scenario runner, whose hand-off note and comparison sentence follow it. The response keeps its shape: `spendAt85`/`spendAtMidpoint`/`spendAt80` carry the spends at the range's maximum, midpoint and minimum.

## Technical Context

**Language/Version**: C# / .NET 10 (Optimizer, Web); vanilla JavaScript (wwwroot)

**Primary Dependencies**: none new

**Storage**: none (the range isn't remembered between visits)

**Testing**: xUnit (`MonteCarloSimulation.Optimizer.Tests`, `MonteCarloSimulation.Web.Tests`), Node `node --test` (`tools/*/*.test.mjs`, `.github/scripts/*.test.mjs`), a browser check of the Optimal page and the hand-off

**Target Platform**: Azure App Service (Linux), browsers

**Project Type**: web app + engine library

**Performance Goals**: no slower; the step count doesn't depend on the range (FR-011)

**Constraints**: with 80 and 85, or neither sent, results, step counts and the stream are bit-identical (FR-010); no Core change; no Strategy Lab change

**Scale/Scope**: about 10 source files, plus tests and docs

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| I. The goal decides | The rules that choose the withdrawal order, conversion line and purchases are unchanged; only the survival they're judged at moves, and only when a Plus visitor moves it. 80-85% stays the default and the range the Strategy Lab measured at. FR-014 amends principle I's wording in this PR (MAJOR, 1.1.0 → 2.0.0, the owner's call: the goal is redefined), so the constitution describes the feature; the lab-rerun rule is read as not applying, since no choice's rule changes. |
| II. One engine | No financial math changes: Core is untouched, and the Optimizer still reads its spends with `SpendAtSurvival`. The page's percent formatting is presentation only. |
| III. Tested before it ships | Optimizer and Web tests pin the range (exact fractions, the spends read off the same break-evens, unchanged step counts, the default bit-identical, validation, the Free 403); a Node test pins the comparison sentence; both suites run; the page is checked in a browser. |
| IV. English and Spanish | Every new or reworded string is in `en.json`/`es.json` or a `data-i18n` key with its Spanish; server messages get `server.*` templates and the fields `field.*` names; the review sheet is regenerated. |
| V. Paid features in one place | Changing the range is `optimizer-full` (a feature check). The page locks the fields for Free and the server refuses another range with a 403 (`FreeTier.LockedSurvivalRange`). |

Gate: passes (principle I by the amendment in the same PR, as the constitution's governance asks).

## Project Structure

### Documentation (this feature)

```text
specs/009-survival-target/
├── spec.md
├── plan.md            # this file
├── research.md        # decisions and the alternatives weighed
├── data-model.md      # SurvivalRange, the request fields, the hand-off fields
├── contracts/
│   └── optimal-request.md   # POST /api/optimal: the two new fields, their errors, the response's field meaning
├── quickstart.md      # how to check it
├── tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Optimizer/
├── SurvivalRange.cs            # new: the range, its fractions, its limits and checks
├── OptimizationModels.cs       # OptimizationInputs.Survival (default SurvivalRange.Default); comments on the spends' meaning
└── SpendingOptimizer.cs        # BestCandidate reads inputs.Survival; the three constants removed; comments

MonteCarloSimulation.Web/
├── OptimalRequest.cs           # SurvivalMin/SurvivalMax (double?), their validation, ToSurvivalRange(), ToInputs sets Survival
├── FreeTier.cs                 # LockedSurvivalRange(request, access): optimizer-full
├── Program.cs                  # /api/optimal adds LockedSurvivalRange to its 403 check
└── wwwroot/
    ├── optimal.html            # the Survival range fieldset beside Simulated markets; intro and hint get ids, no data-i18n
    ├── optimal.js              # initSurvivalRange (custom validity, intro/hint), readRequest, card, note, table, hand-off
    ├── inputs.js               # Inputs.survivalRange(source), Inputs.survivalTarget(range) (shared by both pages)
    ├── app.js                  # hand-off note's {target}; the hand-off run's view.survivalRange; storyLines passes it
    ├── run-story.js            # tip(f, range): thresholds from the range; the "you chose" wording off 80-85
    ├── styles.css              # .survival-range, like .markets-choice
    └── i18n/en.json, es.json   # new and reworded keys

tests: Optimizer.Tests/OptimizerTests.cs; Web.Tests/OptimalEndpointTests.cs, TierAccessTests.cs, PagesTests.cs;
       tools/run-story/run-story.test.mjs; docs/i18n-review.csv regenerated
docs: CLAUDE.md (Goal, Optimizer, hand-off, run-story), README (Optimizer paragraph), .specify/memory/constitution.md (principle I)
```

**Structure Decision**: existing projects; one new source file (`SurvivalRange.cs`).

## Design

### 1. The range (Optimizer)

New `MonteCarloSimulation.Optimizer/SurvivalRange.cs` (no BOM):

- `public sealed record SurvivalRange` with a constructor `(int minPercent, int maxPercent)` that throws `ArgumentOutOfRangeException` unless `IsValid(min, max)`; properties `MinPercent`, `MaxPercent`.
- `public const int Lowest = 50, Highest = 99;` `public static SurvivalRange Default { get; } = new(80, 85);`
- `public static bool IsValid(int min, int max) => min >= Lowest && max <= Highest && min < max;` (which puts both in range).
- `public double High => MaxPercent / 100.0;` `public double Midpoint => (MinPercent + MaxPercent) / 200.0;` `public double Low => MinPercent / 100.0;` One division each, so 80/85 give exactly 0.80, 0.825 and 0.85: each literal is the correctly rounded quotient. A test pins `==`.

`OptimizationInputs` gains `public SurvivalRange Survival { get; init; } = SurvivalRange.Default;` with a comment: the range whose midpoint the search maximizes; `ClaimingAgeResult.SpendAt85/SpendAtMidpoint/SpendAt80` hold the spends at its maximum, midpoint and minimum (names kept so the 80-85 response is byte for byte today's).

`SpendingOptimizer`:
- `BestCandidate`'s `FullSearch` reads `SpendAtSurvival(sorted, inputs.Survival.High)`, `.Midpoint`, `.Low`.
- Remove `HighSurvival`, `MidpointSurvival`, `LowSurvival` (only `BestCandidate` uses them; the Strategy Lab has its own `TargetSurvival`). `SurvivalRange.Default` replaces them.
- Nothing else changes: `BestCandidate`'s probe, `ScreenPurchases`' probe, `BuyOnRetireOn`/`BuyWithArrival`'s comparisons, `OptimumFor`'s recommended age and verified survival all read `SpendAtMidpoint`, which is now the range's midpoint spend (FR-004). `TotalSteps` never reads the range (FR-011).
- Comments that say "80-85%" or "82.5%" (class header, `OptimumFor`, `BestCandidate`, `AnnuityPurchaseDecision`, `ClaimingAgeResult`, `SpendOptimum`) say "the range's midpoint (82.5% by default)".

The Strategy Lab never sets a range and calls `Optimize` with the default (`OptimalDefaults`), so its output and `EngineFingerprint` (Core runs only) are unchanged.

### 2. The request and the server (Web)

`OptimalRequest`:
- `public double? SurvivalMin { get; set; }`, `public double? SurvivalMax { get; set; }`. Doubles, not ints: an `int` binding refuses 90.5 in the JSON reader with the framework's unkeyed 400; a double lets `Validate` key the error (spec, clarification 2).
- In `Validate`, after the paths check, `ValidateSurvival(errors)`: neither sent → nothing. Otherwise each field that is null, not whole (`value != Math.Floor(value)`), or outside 50-99 gets `errors["survivalMin"]`/`errors["survivalMax"] = $"Survival must be a whole percent from {SurvivalRange.Lowest} to {SurvivalRange.Highest}."`; if both pass and `min >= max`, `errors["survivalMin"] = "The minimum survival must be below the maximum."` Written as literal assignments so the i18n test's server-message scan checks them.
- `public SurvivalRange ToSurvivalRange() => SurvivalMin is double min && SurvivalMax is double max ? new((int)min, (int)max) : SurvivalRange.Default;` A method, not a property, so serializing the request in tests doesn't evaluate it. Called only after `Validate` passed, or with neither set.
- `ToInputs` sets `Survival = ToSurvivalRange()`.

`FreeTier.LockedSurvivalRange(OptimalRequest request, Access access)`: empty with `optimizer-full`; otherwise each end that differs from `SurvivalRange.Default` gets `errors["survivalMin"]`/`["survivalMax"] = "Choosing the survival range is a Plus feature."` (a check of `/api/optimal`'s own: `LockedInputs` is shared with endpoints that have no range).

`Program.cs` `/api/optimal`: after `LockedOptimizerAnnuity`, `foreach (var (key, message) in FreeTier.LockedSurvivalRange(request, access)) locked[key] = message;`. The order stays: `LimitOptimizer` (doesn't touch the range), validation's 400, then the 403s. `/api/run/optimize` (`RunRequest.ToOptimizerInputs`) and Optimize Social Security set no range: 80-85 (FR-012).

The stream (`OptimalStream`, `OptimalTeaserEvent`) is unchanged: the teaser is Free's, whose range is always 80-85.

### 3. The Optimal page

`optimal.html`, in `.submit-row` after the Simulated markets fieldset (outside it, since Free can't see that one):

```html
<fieldset class="survival-range">
    <legend><span data-i18n="optimal.survival">Survival range</span> <span class="paid-badge" data-feature="optimizer-full" hidden></span></legend>
    <label><span data-i18n="optimal.survivalMinLabel">Minimum survival</span>
        <input type="number" name="survivalMin" min="50" max="99" step="1" value="80" required data-requires="optimizer-full"> %</label>
    <label><span data-i18n="optimal.survivalMaxLabel">Maximum survival</span>
        <input type="number" name="survivalMax" min="50" max="99" step="1" value="85" required data-requires="optimizer-full"> %</label>
    <p class="subgroup-hint" data-i18n="optimal.survivalHint">The Optimizer recommends the spend at the middle of the range.</p>
</fieldset>
```

paywall.js locks both at their HTML defaults (80, 85; readonly, so constraint validation skips them) with the Plus badge, greys them without a badge in Free Only, and unlocks them in place on `paywall:change` keeping their values. The legend's badge stays visible when enabled. The intro becomes `<p class="page-intro" id="optimal-intro">` and the hint `<p class="subgroup-hint" id="paths-hint">`, keeping today's English in the HTML for a page without script but without `data-i18n` (a static key can't take placeholders); `optimal.intro` and `optimal.pathsHint` move to `en.json` with `{min}`/`{max}`.

`inputs.js` (shared, already in the i18n `SCRIPTS`):
- `Inputs.survivalRange(source)`: `{ min: source?.survivalMin ?? 80, max: source?.survivalMax ?? 85 }` (a request, a hand-off, or null).
- `Inputs.survivalTarget(range)`: the midpoint as text, `Number.isInteger(mid) ? String(mid) : mid.toFixed(1)` ("82.5", "90", "50.5").

`optimal.js`:
- `initSurvivalRange()`: on `input` of either field and on `i18n:change`, check both: a field empty, not whole or outside 50-99 gets `setCustomValidity(t('optimal.survivalInvalid'))`; both fine but min ≥ max, the minimum gets `t('optimal.survivalOrder')`; else both clear. A readonly (locked) field is skipped. When both are valid, `lastValidRange` takes them; then `renderRangeText()` sets `#optimal-intro` and `#paths-hint` from `t('optimal.intro', lastValidRange)` and `t('optimal.pathsHint', lastValidRange)` (FR-006: the fields as entered, the last valid range while one is invalid). It runs once at start, after `I18n.ready`, so the text is in the page's language. The form has no `novalidate`, so an invalid field stops Find optimal and the browser shows the message on it (US2, scenario 6).
- `readRequest` adds `survivalMin: Number(data.get('survivalMin'))`, `survivalMax: Number(data.get('survivalMax'))` (a readonly field is in `FormData`, so Free sends 80 and 85, and the result is today's: FR-008).
- `renderCard`: `const range = Inputs.survivalRange(lastRequest)`; `inBand = rate >= range.min / 100 && rate <= range.max / 100` (for 80/85 the same doubles as today's literals); `t('optimal.spendAbout', { amount, atMax: perMonth(r.spendAt85), atMin: perMonth(r.spendAt80), max: range.max, min: range.min })`; the note `t('optimal.bandNote', range)`.
- `renderClaimingTable`: headings `t('optimal.table.spend85', { max })`, `spend825` with `{ mid: Inputs.survivalTarget(range) }`, `spend80` with `{ min }`. `lastRequest` is the request behind the shown result (set at `start`), so the card and table keep describing the result's range after the fields are edited or the language switches (US1, scenario 5).
- `simulatorHandoff` adds `survivalMin`/`survivalMax` from `Inputs.survivalRange(lastRequest)`. The hand-off stays `version: 3`; missing fields mean 80-85.

`styles.css`: `.survival-range` beside `.markets-choice` (the same border, legend and hint rules). `sizeInputs` sizes the number fields; no width style.

### 4. The hand-off and the comparison sentence (Scenario runner)

`app.js`:
- `handoffText()`'s Optimal-page branch: `t('runner.handoff', { age, amount, iterations, target: Inputs.survivalTarget(Inputs.survivalRange(handoff)) })`; `runner.handoff` says `{target}%` where it said 82.5%. A hand-off without a range reads "82.5" (FR-009).
- The submit handler's results view adds `survivalRange: handoff && !handoff.kind ? Inputs.survivalRange(handoff) : null` (the Optimal page's hand-off has no `kind`; Optimize, Optimize Social Security and shared links have one). Only the hand-off's own run has it: the visitor's next run clears the note first, so it compares with 80-85 (US4, scenario 3).
- `storyLines(view)`: `RunStory.tip(facts, view.survivalRange)`.
- Share scenario copies `view.request`, which has no range (edge case).

`run-story.js` `tip(f, range)`: `min = range?.min ?? 80`, `max = range?.max ?? 85`; on the rounded percent, below `min` → lower, below `max + 5` → in range, else more (80-85: below 80, below 90, else; today's thresholds). With 80 and 85 the keys are today's (`story.tip.lower`/`inRange`/`more`); with another range `story.tip.lowerChosen`/`inRangeChosen`/`moreChosen`, which name "the {min}–{max}% range you chose on the Optimizer". The keys are written as quoted strings (the i18n test's used-key scan). Gordon calls `tip(facts)` and keeps today's sentence.

### 5. Text (English and Spanish)

| Key | Change |
|---|---|
| `optimal.intro`, `optimal.pathsHint` | moved from static HTML to `en.json`/`es.json`, with `{min}`/`{max}` |
| `optimal.survival`, `optimal.survivalMinLabel`, `optimal.survivalMaxLabel`, `optimal.survivalHint` | new static text (HTML English, Spanish in `es.json`) |
| `optimal.survivalInvalid`, `optimal.survivalOrder` | new (the page's validity messages) |
| `optimal.spendAbout` | `{atMax}`/`{atMin}`/`{max}`/`{min}` replace `{at85}`/`{at80}` and the literal 85%/80% |
| `optimal.bandNote` | names `{min}`–`{max}`% and holds for both causes (low volatility, a range narrower than one market's share; FR-005) |
| `optimal.table.spend85/825/80` | `{max}`/`{mid}`/`{min}` |
| `runner.handoff` | `{target}` |
| `story.tip.lowerChosen/inRangeChosen/moreChosen` | new |
| `field.survivalMin`, `field.survivalMax` | new |
| `server.survivalWhole`, `server.survivalOrder`, `server.plusSurvival` | new templates for the server's messages |

Then `node tools/i18n/review-sheet.mjs`.

### 6. Tests

- **Optimizer** (`OptimizerTests.cs`):
  - `SurvivalRange.Default`'s fractions `==` 0.85, 0.825 and 0.80; 90-95 gives 0.95, 0.925, 0.90; the constructor refuses 49-85, 80-100, 85-85 and 90-80.
  - With a single candidate (conversions off, Tax-optimized pinned), each claiming age's spends in a 90-95 run equal `SpendAtSurvival` of that age's own break-evens (`PathSimulator.BreakEven` on the same `SeededPaths`) at 0.95, 0.925 and 0.90, and the 80-85 run's at 0.85, 0.825, 0.80 (FR-003).
  - The default mix at 200 paths with 90-95: verified survival in [0.90, 0.95], the recommended spend below the 80-85 one (SC-001 in miniature).
  - `TotalSteps` and the listener's count for 90-95 with purchase options equal the 80-85 count (FR-011).
  - Inputs without `Survival` and with `SurvivalRange.Default` give equal results, purchases included (FR-010's wiring).
- **Web**:
  - `OptimalRequest.Validate`: neither → no error and `ToSurvivalRange()` is the default; 49 / 100 / 90.5 / missing on either side → that field's key; 85-85 and 90-80 → `survivalMin`. One endpoint POST of a fraction → 400 keyed `survivalMin` (not the framework's unkeyed 400).
  - Bit-identical stream (FR-010): `POST /api/optimal` with neither field and with 80/85 → identical `start` and `result` lines and the same progress lines (sorted, since worker threads report out of order).
  - 90-95 (167 paths): the streamed result equals `SpendingOptimizer.Optimize` on `ToInputs` with that range, and `totalSteps` equals the 80-85 run's.
  - `TierAccessTests`: a Free visitor's 90-95 → 403 keyed `survivalMin` and `survivalMax`; only the maximum changed → only `survivalMax`; 95-90 → the 400 first; 80/85 sent → the same teaser as neither sent; a Plus visitor's 90-95 streams.
  - `PagesTests`: the two fields on `optimal.html` (number, 50-99, step 1, 80/85, required, `data-requires="optimizer-full"`), inside `.submit-row` but outside `.markets-choice`, with the legend's badge; the intro and hint carry ids and no `data-i18n`.
- **Node** (`tools/run-story/run-story.test.mjs`): `tip` without a range and with 80-85 gives today's keys at 79/80/89/90%; with 90-95 the "Chosen" keys at 89/90/99/100%, carrying `min`/`max`.
- **Measured before the change** (a scratch program, not committed): the default household's `OptimizationResult` JSON hash and step count at 500 and 167 paths, with and without purchase options. The rerun after the change must match (recorded in the PR).

### 7. Docs

- `CLAUDE.md`: the Goal (80-85% the default and the range every choice was measured at; the Optimizer's range for Plus); the Optimizer paragraph (`SurvivalRange`, `OptimizationInputs.Survival`, what the three spend fields mean, `survivalMin`/`survivalMax`, `FreeTier.LockedSurvivalRange`); the Optimal page paragraph (the fieldset; the intro, hint, card and table follow the range); the hand-off (`survivalMin`/`survivalMax`, the note's `{target}`); the results summary's comparison sentence (`view.survivalRange`, the "Chosen" keys).
- README: the Optimizer paragraph (the range, Plus, default 80-85).
- `.specify/memory/constitution.md`: principle I (80-85% the default and the measuring range; a Plus visitor may aim the Optimizer elsewhere; moving the target isn't a change to the choices), version 2.0.0 (MAJOR: the principle is redefined, the owner's decision), Last Amended 2026-12-18. The speckit-constitution skill's Sync Impact Report is scratch material removed before commit, and the file carries none, so the report is recorded here instead:
  - Version: 1.1.0 → 2.0.0. Modified principle: I. The goal decides (title unchanged). Added or removed sections: none. Templates needing updates: none (`.specify/templates/*` don't quote principle I's range). Follow-ups: none.

## Complexity Tracking

None.

## Analysis notes (speckit-analyze, 2026-12-18)

A consistency pass over spec.md, plan.md and tasks.md before implementation:

- **Coverage**: every FR (001-014) and buildable SC (001-005) maps to at least one task; no task lacks a requirement. FR-009's "a hand-off without a range reads as 80-85" rests on `Inputs.survivalRange`'s defaults, checked in the browser (T030), since the hand-off code is DOM-bound and has no Node test.
- **Fixed**: FR-014 said the plan would propose PATCH or MAJOR for the constitution; the owner decided MAJOR (1.1.0 → 2.0.0). spec.md now says so, in FR-014 and the review notes.
- **Fixed**: the first clarification (the asset mix stays the user's input) is confirmed by the owner (2026-12-18); spec.md marks it confirmed.
- **Noted, not a conflict**: `optimal.bandNote` is reworded for every range, 80-85 included (FR-005 asks for wording that holds for both causes). FR-010's bit-identical promise covers results and the stream, not page text, so this is consistent.
- **Constitution**: principle I's current wording (80-85% as the goal) conflicts with the feature until T027 amends it in the same PR, as its governance requires; no other principle is affected.
