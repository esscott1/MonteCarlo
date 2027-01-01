# Contract: the Game tab's markup, for tests and assistive technology

- `#chart-tile` keeps `class="graph-tile"` first. Inside it: a `role="tablist"` with `#tab-graph` and `#tab-game`, and the panels `#panel-graph` (today's chart) and `#panel-game`.
- `#game-markets`: a `role="radiogroup"` of five buttons, `data-market` `worst`, `p10`, `p50`, `p90`, `best`, the chosen one `aria-checked="true"`. Without `game`, the four others are disabled and carry the badge.
- `#game-scene`: the drawing, with `data-state` (`parked`, `driving`, `paused`, `finished`, `stopped`, `preview-end`), `data-market`, `data-year` (the calendar year the car is in) and `data-rough` (`true` in a shortfall year).
- `#game-play` (Play, Pause or Replay by state), `#game-speed`, and with reduced motion `#game-previous` and `#game-next` in place of Play.
- `#game-charge` and `#game-speedometer`: the gauges, each with its figures as text (`data-charge` the percent as shown; `data-spent` and `data-desired` whole dollars a month).
- `#game-status`: a visually hidden `aria-live="polite"` line with the current year in words.
- Signs are elements with `data-sign` (`marker`, `returns`, `phase`, `event`, `finish`, `shortfall`, `plus`) and `data-year`.
- Before the first run: `data-state="parked"` and `#game-empty` visible.
