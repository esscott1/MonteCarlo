# Data model: start fresh, and launch from the planner pages

Everything is in the browser tab's session. Nothing is added to the server or to the inputs file format.

## Launch (`sessionStorage.playLaunch`)

| Field | Values | Meaning |
|---|---|---|
| `version` | `1` | Anything else is treated as a launch that didn't arrive |
| `from` | `runner`, `optimizer` | The page it came from, for the game's note |
| `file` | text | An inputs file (version 3): a `runner` file, or an `optimizer` file when Thomas must ask |

Written by the planner page, removed from it as soon as the tab is opened, and removed by the game as soon as it's read.

## Kept plan (`sessionStorage.playPlan`, still version 2)

- `plan.how` gains `runner` and `optimizer` beside `file` and `thomas`.
- The unfinished interview's `file` gains an optional `from: 'optimizer'`; a launched interview has no file name.

Older kept plans read as before.

## What happens to the kept plan

| Event | Result |
|---|---|
| A launch arrives with a full plan | The launched plan is kept, in its own tab |
| A launch arrives without the spend and claim | An interview with two questions is kept |
| A launch was expected but didn't arrive | Nothing is kept; the bank says so |
| Start a new plan, confirmed | Nothing is kept; late answers are ignored |
| Start a new plan, declined | No change |
| Start this trip over | Only the decisions go; the plan stays |
