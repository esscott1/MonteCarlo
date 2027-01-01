# Contract: the Game tab's additions

## Markup (in `#panel-game`)

- `<input type="range" id="game-progress" class="game-progress" min="0" step="any" data-i18n-aria-label="game.progress">` between the scene and the gauges. Disabled until there are results; before Play it can already be moved.
- `#game-speed` as today; its label now starts at "Speed 0.5×".

## What the tests read

| Where | Value |
|---|---|
| scene `data-state` | `parked`, `driving`, `paused`, `finished`, `arrived`, `wall`, `preview-end` |
| scene `data-rough` | `true` in a short year |
| scene `data-year` | the year showing |
| `#game-progress` | `value` (years from the start), `max`, `aria-valuetext` |
| a marker | its text, "2035 (63 yrs old)" |
| a returns figure | class `negative` when below zero |
| `#game-recharge` | its text, "Recharging: Social Security ($3,500), Annuity ($2,300)" |

## Year table

- A short year's `<tr>` has the class `short-year`.
- Its Withdrawal cell opens with `.short-line`.
- After the table of a run that fell short: today's sentence, then `.counted-zero-note`.
