# Contract: the road's dashboard (`#road-dash`)

What the page's tests and other scripts may rely on. Ids not listed here are as in `specs/036-play-the-game/contracts/play-page.md`.

## The balance gauge (`#road-charge`)

| Element | Attribute | Value |
|---|---|---|
| `#road-charge` | `data-direction` | `up`, `down`, or absent when the year has no arrow |
| `#road-charge-arrow` | `hidden` | set when the year has no arrow |
| | `data-direction` | `up` or `down` |
| | `aria-label` | `play.balance.up` or `play.balance.down`, in the page's language |
| | text | "▲" or "▼" |

`data-charge`, `data-balance` and `data-level` are unchanged.

## The speedometers

| | Today's dollars | Future dollars |
|---|---|---|
| The dial | `#road-spend-today` | `#road-spend` |
| `data-spent` | the year's monthly spending in today's dollars, whole | in future dollars, whole (unchanged) |
| `data-desired` | the year's planned monthly spending in today's dollars, whole | in future dollars, whole (unchanged) |
| `data-max` | the scale's maximum, whole dollars | the same |
| Needle | `#road-today-needle` | `#road-needle` |
| Planned-spend mark | `#road-today-mark` | `#road-desired-mark` |
| Left end label | `#road-today-min`, "0" | `#road-future-min`, "0" |
| Right end label | `#road-today-max`, `GameTrip.maxLabel` | `#road-future-max` |
| Caption | `#road-today-caption`, `play.dial.today` | `#road-future-caption`, `play.dial.future` |
| Spent line | `#road-today-spent-text` | `#road-spent-text` |
| Desired line | `#road-today-desired-text`, `play.desiredToday` | `#road-desired-text`, `play.desired` |

A needle's and a mark's `transform` is `rotate(a 50 50)`, with `a` from -90 (0 dollars) to 90 (the maximum or more): `-90 + 180 × min(1, amount ÷ max)`.

`#road-short` stays with the future-dollars dial. `#road-spend-change` (`#road-spend-less`, `#road-desired`, `#road-spend-more`) sits under the today's-dollars dial; `#road-desired` keeps `data-monthly` and reads `play.spend.desired`, "{amount} a month, in today's dollars".

## The overhead sign

The group holding a year's life phases and events has class `drive-life` and `data-overhead="true"`; inside it, `.drive-gantry-post` (at the left roadside), `.drive-gantry-arm` (across) and the board. Each line keeps `data-sign` (`phase` or `event`), `data-year`, `data-key` and `data-kind`. No other sign has `data-overhead`.

## `/api/run`

The response's `output` gains `inflationFactors`, a list of one number per model year, for every tier. Nothing else in it changes.
