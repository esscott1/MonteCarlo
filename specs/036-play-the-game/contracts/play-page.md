# Contract: the page `play.html`

What the page promises its tests and the other pages. Text is never pinned: tests read `data-i18n` text and `es.json`.

## Entry and exit

- Splash: `a.splash-tile#tile-play[href="play.html"]`, third in `.splash-tiles`, inside a wrapper that also holds, beside the link and not inside it, `span.paid-badge[data-feature="game"]` with its usual flyout linking to where Plus is unlocked (a link can't hold another control). The splash page loads `paywall.js` for it. For a visitor without the game the tile still opens the preview.
- `play.html` loads, in order: `styles.css`, `theme.js`, `visit.js`, `i18n.js`, `date-fields.js`, `life-phases.js`, `inputs-file.js`, `annuity-payment.js`, `scenario-link.js`, `run-story.js`, `game-trip.js`, `trip-player.js`, `plan-request.js`, `paywall.js`, `play-scenes.js`, `drive.js`, then (B) `social-security-shape.js`, `thomas-script.js`, `thomas.js`, then (C) `drive-decisions.js`, then `play.js`.
- Back arrow to `/`. "Open in the Scenario runner" goes to `index.html#s=5.…`.

## Steps

`main#play[data-step]`: `bank` → `advisor` (B) → `road`. `#play-step` says "Step 1 of 2" or "Step 2 of 2".

| Step | Elements |
|---|---|
| `bank` | `#bank-scene` (SVG, `role="img"`, translated label); `#play-upload` (button) with `#play-file` (`input[type=file]`, `.json`); `#play-go-inside` (B); `#play-note` (`aria-live`; the file's note, or why it was refused); `#play-preview-note` for a visitor without `game` |
| `advisor` | `#advisor-scene`; `#thomas-tabs` (the seven tab names, the current one `aria-current`); `#thomas-says` (`aria-live`); `form#thomas-answer` with the question's input(s), `#thomas-error`; `#thomas-fills`; `#thomas-count`; `#thomas-back`, `#thomas-next`; `#thomas-upload`; on the summary `#thomas-drive`, `#thomas-save` |
| `road` | `#road-markets` (radio group, five buttons `data-market`, locked ones `.locked` with the badge); `#road-status` (`aria-live`); `#road-scene` (SVG); `#road-mirror`; `#road-dash` with `#road-charge`, `#road-spend`; `#road-controls` (`#road-play`, `#road-speed`, `#road-progress`, `#road-previous`, `#road-next`); `#road-ending` (the ending's text and buttons `#road-again`, `#road-save`, `#road-open-runner`, `#road-new-plan`) |

## What the scene reports (read by tests)

- `#road-scene[data-state]`: `parked`, `driving`, `paused`, `finished`, `arrived`, `wall`, `preview-end`, `station` (C).
- `#road-scene[data-year]`: the calendar year being driven. `[data-rough]`: `true` in a short year.
- Each sign in view: `[data-sign]` = `marker`, `returns`, `phase`, `event`, `rough`, and (C) `off-ramp`, `on-ramp`, `keep-working`, `turn`, `station`; with `data-year`.
- `#road-mirror[data-year]`: the year behind, absent in the first year.
- `#road-progress`: `input[type=range]`, its value the position in years, `aria-valuetext` the year and age.

## Decisions (C)

- `#road-spend-less`, `#road-spend-more` under the speedometer; `#road-desired` the desired monthly spend.
- `#road-offers`: one button per open offer for the year, `data-offer` = `stopWork`, `keepWorking`, `returnToWork`, `claim`, `annuity`; empty when none.
- `dialog#station`: the rate line, `#station-amount`, `#station-paid-with`, `#station-cola`, `#station-buy`, `#station-leave`.
- `#road-decisions`: the list of decisions made, in the ending.
- While a replay is awaited the scene keeps `data-state` and sets `aria-busy="true"`; the trip doesn't pass the end of the current year until it arrives.

## Events

- `play:plan` (detail: how it was made) when a plan is ready; `play:trip` (detail: the trip) when a trip is built or rebuilt.
- The page listens to `i18n:change` (redraws in place, same year, same answers) and `paywall:change` (unlocks or locks in place, the plan kept).

## Storage

`sessionStorage.playPlan` only. No `localStorage`, no cookie, nothing sent but `/api/me`, `/api/visits`, `/api/run`, `/api/spia-rate`, (B) `/api/run/check`, (C) `/api/game/drive`.
