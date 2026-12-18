# Research: Let the Optimizer aim for a survival range the user chooses

No open questions remained after the spec's clarifications and review; these are the design decisions the plan rests on.

## 1. How the three fractions are derived

- **Decision**: `High = max / 100.0`, `Midpoint = (min + max) / 200.0`, `Low = min / 100.0`, from whole percents.
- **Rationale**: one IEEE division each; for 80 and 85 the quotients are the correctly rounded doubles 0.8, 0.825 and 0.85, identical to today's literals, so `SpendAtSurvival`'s `Math.Ceiling(survival * n - 1e-9)` sees the same values and every default result is bit-identical.
- **Alternatives**: `(min / 100.0 + max / 100.0) / 2` (two roundings; happens to give 0.825 too, but needn't in general); storing fractions in the request (fractions like 0.925 are what the spec's "whole percents" rule avoids).

## 2. Where the range lives

- **Decision**: a `SurvivalRange` record in the Optimizer project, on `OptimizationInputs.Survival` with `SurvivalRange.Default`.
- **Rationale**: only the Optimizer reads break-evens; Core is untouched (principle II, spec assumption). A default value keeps every existing caller (the runner's Optimize, the Strategy Lab's `OptimalDefaults`, every test) on 80-85 without edits.
- **Alternatives**: three doubles on `OptimizationInputs` (loses the whole-percent and order invariants); a parameter to `Optimize` (every overload and caller changes).

## 3. The request's types

- **Decision**: `double?` for `survivalMin`/`survivalMax`, checked whole in `Validate`.
- **Rationale**: an `int?` binding fails 90.5 in the JSON reader, before validation, with the framework's unkeyed 400; the spec asks for a 400 keyed to the field.
- **Alternatives**: `int?` with a custom converter (more code for the same result).

## 4. The response's field names

- **Decision**: keep `spendAt85`, `spendAtMidpoint`, `spendAt80`, meaning the spends at the range's maximum, midpoint and minimum.
- **Rationale**: renaming them changes the 80-85 stream's bytes (FR-010). The page knows the range from the request it sent (`lastRequest`), so the response needn't echo it.
- **Alternatives**: new names plus the range in the result (breaks byte identity, and the hand-off, the runner's Optimize and Gordon read these names).

## 5. Free

- **Decision**: refuse a Free visitor's non-default range with a 403 keyed to each changed field (`FreeTier.LockedSurvivalRange`), checked after validation like the other paid inputs.
- **Rationale**: principle V (the server enforces every lock the page shows); the spec's clarification 4. `LockedInputs` is shared with the runner's endpoints, which have no range, so it's `/api/optimal`'s own check beside `LockedOptimizerAnnuity`.
- **Alternatives**: `LimitOptimizer` quietly resetting it to 80-85 (what the 62/70 amounts and path count get; the spec chose refusal on purpose).

## 6. The page's dynamic text

- **Decision**: the intro and the Simulated markets hint move from static `data-i18n` text to `en.json` templates with `{min}`/`{max}`, rendered by `optimal.js` from the fields (the last valid range), keeping their English in the HTML for a page without script.
- **Rationale**: a static `data-i18n` element can't take placeholders (`i18n.js` swaps its whole `innerHTML`).
- **Alternatives**: spans inside the static text filled after each language switch (fragile, and translators would see markup); a second "custom range" key beside the static one (two texts for one sentence).

## 7. The comparison sentence after a hand-off

- **Decision**: `RunStory.tip(f, range)`, thresholds below min / below max + 5 / above, on the rounded percent; today's keys for 80-85, new `…Chosen` keys ("the range you chose on the Optimizer") for any other range.
- **Rationale**: FR-009 and US4; with 80-85 the thresholds and text are exactly today's, and "the range the app aims for" would be untrue of a range the user chose.
- **Alternatives**: one parameterized key for all ranges (would change today's sentence, which Gordon and the runner's own runs keep).

## 8. Before-and-after check

- **Decision**: a scratch console program (not committed) hashes the default household's `OptimizationResult` JSON at 500 and 167 paths, with and without purchase options, and prints the step counts; run before the change and after.
- **Rationale**: the committed tests compare the default path with the explicit 80-85 path in the same build; the scratch run compares across builds, against the code before the change.
