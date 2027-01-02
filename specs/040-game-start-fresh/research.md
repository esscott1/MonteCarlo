# Research: start fresh, and launch from the planner pages

## 1. How the plan reaches the new tab

- **Decision**: Put it in the planner tab's `sessionStorage`, open `play.html` with `window.open` (keeping the opener), then remove it from the planner tab at once. The new tab begins with a copy of the opener's session, which is defined browser behaviour.
- **Rationale**: Nothing outlives the two tabs, nothing goes in an address or to the server, and a reload of the game works as now.
- **Alternatives considered**: `localStorage` (shared by all tabs, and leaves balances behind if the game never loads); a link with the plan in it (stays in the browser's history); messages between the tabs (needs both alive and a handshake).
- **If a browser doesn't copy the session**: the address ends `#launch`, so the game knows a plan was expected, says it didn't arrive, and offers the usual ways in.

## 2. The format

- **Decision**: The saved inputs file's text, built by `InputsFile.build` and read by `InputsFile.parse`.
- **Rationale**: A launched plan is then treated exactly as an uploaded one (FR-010), checked by the same code, and a future input is covered once the file holds it.
- **Alternatives considered**: The runner's request (loses whose quote a payment is and the phase ages); the Optimizer's `simulatorHandoff` (a second format for the game to read).

## 3. Waiting for annuity rates

- **Decision**: Don't wait on the planner page. The file holds a payment only when it's the visitor's own quote, and the game prices the rest itself.
- **Rationale**: A new tab opened after a wait can be blocked as a pop-up. This changes one edge case in the spec, which is updated.

## 4. Does a recommendation still match the page?

- **Decision**: Compare the request the page would send now with the one behind the result, as JSON.
- **Rationale**: It covers every input a result depends on, including ones added later. An input changed and changed back matches again. The mix the Optimizer chose isn't an edit: `readRequest()` already gives the visitor's own. The phase ages are only names, aren't in the request, and are read from the page.
- **Consequence**: Changing the Simulated markets or the Confidence range also makes it out of date, which is right: the spend was found with them.

## 5. The recommended plan as a runner plan

- **Decision**: The page's shared inputs with the chosen mix's allocations, the midpoint spend, the recommended start date and benefit, and one SPIA row per purchase, each priced from today's rate for the sex the Optimizer used.
- **Rationale**: The same plan Run in Scenario runner hands over, rounded the same way. A browser test requires both to post the same request.

## 6. One button or several

- **Decision**: One Start a new plan button above the bank and the desk, one in the road's row of driving controls, plus the ending's own.
- **Rationale**: The first design had a single button above every step. Built, it was out of view while driving: at 1280 x 900 the player scrolls down to the controls. All three do the same thing.
