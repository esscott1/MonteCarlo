# Research: Play the game - dashboard fixes

## Why the speedometer moved the wrong way

- **Finding**: `drive.js` sets the scale's top to 1.25 times the largest planned monthly spend of the trip's years, each time it draws. A spend decision takes effect next January and the trip is replayed, so lowering the spend lowers the top while the current year's amounts stay the same: the needle and the mark swing right. Raising it does the reverse.
- **Decision**: a scale set once per trip from the plan's starting monthly spend, as the spec requires.

## Where today's dollars come from

- **Decision**: the engine reports each model year's inflation factor once per result (`SimulationRunOutput.InflationFactors`); the page divides a year's shown future dollars by it.
- **Rationale**: inflation is the engine's rule (2.5% a year through the first 20 years of retirement, then 1%, from 2026). The constitution keeps financial math in one place, and a copy in the page would drift. A year's planned spending with no events is the withdrawal × the factor, so dividing gives the starting spend exactly.
- **Alternatives considered**: working the factor out in the page (a second copy of the rule); a factor on every year of every run (`RunYearDetail`: about a hundred times the bytes for a figure that is the same in every run); having `/api/game/drive` send it (the Free preview and the first trip never call it).

## The scale when the starting spend is 0

- **Decision**: fall back to 1.25 times the trip's largest planned monthly spend, in each dial's own dollars, worked out when the trip is first set and kept through replays.
- **Rationale**: 4 × 0 is no scale. The fallback is today's rule, made fixed for the trip so the direction is still right.

## The arrow's comparison

- **Decision**: a year's ending balance against the year before's, both in whole dollars; none in the first year (the spec).
- **Alternatives considered**: following the balance as it animates within the year (the same answer all year, since the gauge moves in a straight line between the two).

## The arrow's colours

- **Decision**: two new tokens, `--play-up` and `--play-down`, beside the other `--play-*` tokens. The dashboard is dark in both modes, so the existing `--positive` and `--danger`, made for the page's light and dark surfaces, may not read there; the shape of the arrow carries the direction for anyone who can't tell the colours apart.

## The overhead sign

- **Decision**: redraw the life board's support as a gantry (post at the left roadside, arm across, board over the lanes), placed on the road's centre line, keeping the board's text and behaviour.
- **Rationale**: the owner's description. Standing the group on the centre line lets the existing perspective placement scale and move it like any sign; only its local drawing differs.
- **Alternatives considered**: a board spanning two posts, one each side (the owner asked for the support on the left only); keeping it at the roadside but taller (not over the road).

## Layout at phone width

- **Decision**: the dashboard wraps to two rows below the page's existing narrow breakpoint, the two speedometers side by side on the second. The layout baselines cover only the two input pages, so no baseline changes; a browser test checks that nothing on the dashboard overflows or overlaps at the narrow size.
