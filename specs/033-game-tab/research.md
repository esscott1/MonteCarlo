# Research: Game tab

## R1. Keeping the three returns without changing a draw

**Decision**: `AssetMix.DrawReturn` gets an overload that also hands back the year's stock, bond and cash returns in a small struct. It draws the same three normals in the same order and blends them with the same arithmetic in the same order (each class's return first, then weight × return, summed left to right), so the blended figure is bit-identical. The existing `DrawReturn(random)` calls it. Only the reporting mode (`Simulate`, which builds `RunYearDetail`) keeps the struct; the lean mode (`Survives`, precomputed paths) is untouched.

**Rationale**: one place draws returns (constitution II), nothing is allocated in the year loop, and the lean searches pay nothing.

**Alternatives considered**: drawing the classes a second time from a copied `Random` (two places to keep in step); storing whole paths of class returns (the engine draws lazily, and a failed run stops drawing).

**Check**: seeded engine runs, the Optimizer's default result, the `/api/optimal` stream and the Strategy Lab's `EngineFingerprint` hashed before and after; `LeanRunTests` unchanged.

## R2. Where the figures sit in the results

**Decision**: three nullable figures on `RunYearDetail`: `StockReturn`, `BondReturn`, `CashReturn` (annual draws, like `RateOfReturn`). Null when the parameters have no `AssetMix` (the Strategy Lab).

**Rationale**: `RunYearDetail` is where a per-year figure goes, and named fields read like the rest of the JSON.

**Alternatives considered**: one array per year (smaller, but unlike every other field); sending them only for the five runs the Game tab can play (the ranking that picks those runs is page code, `run-story.js`, and copying it to the server would put it in two places).

**Size**: about 110 bytes a year before compression on about 530 today, and random digits compress poorly. Estimated 15-20% more for a Plus visitor's results as sent. T001 measures it; SC-007 allows 20%. A Free visitor's response doesn't change.

## R3. Leaving the returns out for a visitor without the feature

**Decision**: a new feature id, `game`, in Plus and Pro. `/api/run` writes its response through one view that takes two answers: may the visitor see tax detail, and may they see class returns. `FreeRunView`'s type-info modifier is extended: with class returns off, the three properties are skipped in every year. Both on is today's plain response plus the three figures. The options cache key gains the flag.

**Rationale**: one pass, no second serialization, and each lock is a feature check (constitution V). The two features are independent in config even though Plus has both.

**Alternatives considered**: tying the returns to `tax-detail` (the issue makes the Game its own paid thing, and the returns are kept for every year, not only the later ones).

## R4. What the preview locks

**Decision**: the page limits a visitor without `game` to three years of the 50th percentile run (`GameTrip.PREVIEW_YEARS`, 3). The server doesn't trim those years.

**Rationale**: a Free visitor already receives every run's spending and balances for every year, and the year tables show them. The preview shows nothing the results page doesn't. The only paid data are the class returns, which the server withholds (R3).

## R5. Which run each button plays

**Decision**: `run-story.js` exposes its ranking (`RunStory.ranked(runs)` and `RunStory.at(ranked, share)`), and `facts` uses them, so the summary and the Game pick from one piece of code. Worst case is index 0, Best case the last, and 10th/50th/90th are `floor((n - 1) × share)`.

**Rationale**: the owner's answer, and SC-004 (the 50th and 10th percentile trips are the runs the summary describes).

## R6. Turning a run into a trip

**Decision**: a new script with no DOM and no text, `game-trip.js` (`window.GameTrip`), turns a finished `view` and a market into a trip: its years (calendar year, months covered, spent, desired, the monthly figures, balance, charge, recharge sources, class returns, signs) and its ending. It reads:

- **spent and desired**: `withdrawal`; in a failed run's last year, spent is `withdrawal` less `RunStory.yearShortfall(year).short`, floored at 0, so it agrees with the year table's shortfall line. Monthly figures divide by `yearFraction × 12`.
- **charge**: `balance` (floored at 0) ÷ the starting total (`balanceBands[0].middle`); no percent when that is 0.
- **recharge**: `socialSecurityIncome`, `annuityIncome`, `wageIncome`, `moneyArrivedAfterTax + moneyArrivedTaxDeferred`, each when above 0.
- **phase signs**: `LifePhases.phases` on the run's own plan (`view.parameters`, the job's last day from `view.request.employment`, `view.phaseAges`), each in the year its start falls in.
- **event signs**: `view.request.spendingEvents`, each in the year of its date, with its kind and (for Other) its name.
- **locked money**: a shortfall year with `ageEligible` false and a balance above 0.

`game.js` (`window.Game`) draws it and holds every word through `t()`.

**Rationale**: the arithmetic is testable in Node without a browser, like `run-story.js` and `life-phases.js`, and the drawing can change without touching it.

## R7. Drawing and moving

**Decision**: plain SVG and CSS, no library and no image files, like `chart.js`. The scene is a fixed car, a road that scrolls beneath it, and signs that pass. Position is a function of trip time; `requestAnimationFrame` advances trip time from its own timestamps, never from `Date`. Rough road, smoke and fire are CSS animations switched by a class on the scene. The gauges are SVG in the scene's corners with their numbers as text.

**Rationale**: no build step and no dependency (the project has neither). The browser tests fix `Date` at a set day, so a loop reading `Date.now()` would never move; frame timestamps still run.

**Alternatives considered**: canvas (no DOM for tests or screen readers to read); a CSS-only animation per trip (can't pause, replay or change speed cleanly).

## R8. Reduced motion, keyboard and screen readers

**Decision**: with `prefers-reduced-motion: reduce`, Play is replaced by Previous year and Next year, and the scene jumps a year at a time with no scrolling, shaking, smoke or flame movement. In both modes, a visually hidden `aria-live="polite"` line gives the current year's text (year, spent against desired, charge, returns, signs passed), and the scene carries `data-year` and `data-state` (`parked`, `driving`, `paused`, `finished`, `stopped`, `preview-end`). Market buttons are a radio group; every control is a button.

**Rationale**: FR-027. The same attributes and step mode make the browser tests exact without waiting on time: tests that check figures run with reduced motion, and one test watches a short plan drive at the fastest speed.

## R9. One pull request

**Decision**: one pull request for the issue, with the commits in order: the returns in Core and the response first, then the trip arithmetic, then the tab.

**Rationale**: the returns show nowhere but the Game tab, so shipping them alone gives a visitor nothing, and `/feature` closes one issue with one PR. The order keeps the first commits reviewable alone.

## R10. Speed and state

**Decision**: normal speed is 2 seconds a year; the speed button cycles 1×, 2×, 4×. Nothing is stored. A new result, a tier change or Hide chart stops the trip; a language or theme switch redraws the scene at the same year.

## Measured (T001, T032)

Before and after the change, Release, on the owner's machine.

- **Results unchanged**: hashes of seeded engine runs are identical with an asset mix (`CF77B4FDFE9B6D8F`) and without one (`78F535E14A71CB17`), and so are the seeded paths `SeededReturns` draws (`91C364DAFB30B6DC`, `BE8C74A3C66CA77F`). The Core, Optimizer and Strategy Lab tests pass unchanged.
- **Engine time unchanged**: about 17 ms for the run measured (200 repeats: 17.0-17.5 ms before, 16.5-17.6 ms after).
- **A Free visitor's response**: byte for byte what it was (`FreeRunViewTests` compares it with the reference written the old way).
- **A Plus visitor's response** (`/api/run` through the local web app, the default plan, 99 runs of 38 years, 60 requests each side, alternated):
  - size as sent (Brotli): 2.25 MB before, 2.47 MB after, 10% larger; uncompressed 6.52 MB and 6.89 MB, 6% larger. Inside SC-007's 20%.
  - time: fastest 72.8 ms before and 78.2 ms after (7% longer), median 78.2 and 86.8 ms; uncompressed, fastest 40.9 and 43.6 ms (7% longer). **This misses SC-007's 5% by about two points**, some 5 ms a run: writing and compressing three more figures a year. The engine's own time is unchanged.

**Decided by the owner (2027-01-01)**: 7% is accepted for Plus results, and the figures stay exact. The other choice was to send the three figures rounded (six decimals would shorten each by about half and stay exact to the tenth of a percent the signs show, but the three would then blend to the year's return within a millionth, not bit for bit).
