# Implementation Plan: Remove the annuity the Optimizer added, to re-run it from a clean start

**Branch**: `feature/134-remove-bought-annuity` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/012-remove-bought-annuity/spec.md` (approved, with its Clarifications and Review notes)

## Summary

Both places that run the Optimizer get a way to take its purchases out of the inputs, and the runner's Optimize starts over each time. Nothing changes on the server, in the Optimizer or in Core.

- **The bookkeeping** lives in a new script with no DOM and no text, `bought-annuity.js` (`window.BoughtAnnuity`), pinned by a Node test (`tools/bought-annuity/bought-annuity.test.mjs`), on the pattern of `run-sort.js` and `tools/run-sort/run-sort.test.mjs`. It covers:
  - what a purchase took from each balance field (`took`, moved here from `inputs.js`'s `PURCHASE_FIELDS`/`purchaseTaken`, which now delegate to it);
  - adding an amount back to a field as it stands (`addBack`, a blank counting as 0, rounded to the cent) and `giveBack`;
  - the runner's Optimize request without the rows the last Optimize added (`cleanStart`);
  - the marks a result or a hand-off gives the rows it adds (`fromResult`, `fromHandoff`);
  - forgetting what marks took from a field Gordon fills (`forget`).
- **The Optimal page** (`optimal.html`/`optimal.js`):
  - **Remove the Optimizer's annuity** sits on the Annuity tab, and a link-button with the same action sits in each balance note (`#td-purchase-note`, `#brokerage-purchase-note`, `#roth-purchase-note`).
  - Pressing it adds what the purchase took back into each field (`removePurchase`), sets `bought = null` (so `readRequest`'s `taken()` adds nothing and the next request is identical) and sets a page flag, `purchaseRemoved`. The flag drives the Annuity tab's "removed" status line and the card's line, and the next result clears it.
  - The balance notes gain a sentence about edits (FR-006).
  - **Run in Scenario runner** also hands over `boughtFrom`, what each balance gave for the plan-start purchase (FR-011).
- **The Scenario runner** (`index.html`/`app.js`):
  - Each row added by Optimize or by the hand-off gets a mark, kept in a `WeakMap` keyed by the row element (`optimizerMarks`). The mark follows its row through `renumberAnnuities` and goes when the row is removed.
  - Each marked row shows a line, "Added by the Optimizer", with what Remove gives back (`renderOptimizerMark`).
  - A visitor's edit releases the mark: a trusted `input`/`change` event in the row, or Use this rate. Changes the page makes are synthetic events or plain property sets, so they don't count.
  - The row's Remove gives back what the mark took (`BoughtAnnuity.giveBack`), and so does losing `annuity` (`dropWhenLocked`).
  - Optimize sends `BoughtAnnuity.cleanStart(runRequest(), marks)` and touches the form only when a result arrives. Gordon's balance fills call `optimizerBalancesFilled(fields)`.

## Technical Context

**Language/Version**: vanilla JavaScript (wwwroot, no build step); C# / .NET 10 for the `PagesTests` checks

**Primary Dependencies**: none new

**Storage**: none. Marks and the removed flag are page state for the open tab. The only stored format that grows is the `simulatorHandoff` sessionStorage entry, with an optional `boughtFrom` (FR-011).

**Testing**:
- Node `node --test`: `tools/bought-annuity/bought-annuity.test.mjs` (new) and the i18n test.
- xUnit `PagesTests`: script order, DOM-free script, markup, the pages' use of the module.
- The existing server, Optimizer and engine tests, unchanged (FR-013).
- A manual browser check as Plus on both pages (quickstart.md), as the spec's "How it's tested" assigns.

**Target Platform**: browsers (desktop and a 375 px phone width)

**Project Type**: web app (static page scripts)

**Performance Goals**: none beyond today's. Every operation is a handful of field writes.

**Constraints**:
- FR-013: no change to any `.cs` file outside `MonteCarloSimulation.Web.Tests`, to any request or response, or to `scenario-link.js`.
- The Free teaser and Free Only mode are unchanged.
- FR-018: Remove is never locked (no `data-requires`, no feature check).
- All new text goes through i18n (FR-014), and every control is a real button (FR-015).

**Scale/Scope**:
- One new script and its Node test.
- Edits to `inputs.js`, `optimal.js`, `optimal.html`, `app.js`, `index.html`, `gordon.js`, `styles.css` (only if needed), `en.json`, `es.json`, `docs/i18n-review.csv`, `PagesTests.cs`, `CLAUDE.md` and `README.md`.

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| I. The goal decides | No model choice changes; no Strategy Lab rerun (spec Assumptions). |
| II. One engine | No financial math is added. The amounts given back are the Optimizer's own per-field `source` figures (`AnnuitySource`), which the pages already use to lower and add back. The module only adds and rounds them. |
| III. Tested before it ships | The Node test pins every add-back, mark and clean-start rule. `PagesTests` pins the script order, the markup and the pages' calls into the module. Both suites run before the PR. Every manual item in the spec is a quickstart step done in a browser. |
| IV. English and Spanish | Every new string is a `data-i18n` key (HTML) or a `t()` key (`en.json`), with Spanish in `es.json`, and the review sheet is regenerated. `bought-annuity.js` has no text, so it stays out of the i18n `SCRIPTS` list. |
| V. Paid features in one place | No new feature check. Removing isn't paid (FR-018), and the server enforces nothing new, since requests don't change. The purchase itself stays behind `annuity`, as today. |

Gate: passes. Re-checked after design: passes (no violations, nothing in Complexity Tracking).

## Project Structure

### Documentation (this feature)

```text
specs/012-remove-bought-annuity/
├── spec.md
├── plan.md              # this file
├── research.md          # decisions and alternatives
├── data-model.md        # Took, a runner mark, the Optimal page's purchase state, the hand-off addition
├── contracts/
│   └── bought-annuity.md  # window.BoughtAnnuity's functions, the hand-off's boughtFrom, the markup hooks
├── quickstart.md        # tests, and the manual browser check
├── tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Web/wwwroot/
├── bought-annuity.js  # new (no BOM, CRLF): window.BoughtAnnuity - FIELDS, ACCOUNTS, took, none, cents, addBack,
│                      #   giveBack, total, forget, byAccount, cleanStart, fromResult, fromHandoff
├── inputs.js          # PURCHASE_FIELDS and purchaseTaken delegate to BoughtAnnuity (same exports, same results)
├── optimal.html       # <script src="bought-annuity.js"> before inputs.js; #remove-bought on the Annuity tab;
│                      #   .purchase-note-text + .purchase-note-remove in each balance note; #annuity-status tabindex="-1"
├── optimal.js         # purchaseRemoved, running; removePurchase/initRemovePurchase; renderPurchaseNotes,
│                      #   renderBalanceNotes, renderCard; simulatorHandoff's boughtFrom
├── index.html         # <script src="bought-annuity.js"> before inputs.js; .annuity-optimizer-mark in the row template
├── app.js             # optimizerMarks (WeakMap); markRows, releaseOptimizerMark, renderOptimizerMark, giveBackToBalances,
│                      #   optimizerBalancesFilled; Remove handler; dropWhenLocked; initOptimize's cleanStart;
│                      #   applyOptimized; addHandoffAnnuities returns its rows; applySimulatorHandoff marks
├── gordon.js          # setTaxDeferred / setRoth / setBrokerage call optimizerBalancesFilled
├── styles.css         # only if the mark or the Remove button need spacing (existing tokens only)
└── i18n/en.json, i18n/es.json

tools/bought-annuity/bought-annuity.test.mjs     # new Node test (CI runs tools/*/*.test.mjs)
MonteCarloSimulation.Web.Tests/PagesTests.cs     # script order, DOM-free, markup, calls into BoughtAnnuity
docs/i18n-review.csv                             # regenerated (committed exception to docs/)
CLAUDE.md, README.md                             # FR-016
```

Unchanged:
- `paywall.js`: its locks fire synthetic events, which marks ignore.
- `scenario-link.js`: links carry no marks.
- `gordon-script.js`: the engine. Only the page layer, `gordon.js`, changes.
- Every `.cs` file outside the test project.

**Structure Decision**: existing projects. There is one new page script beside `run-sort.js`/`run-story.js` and one new Node test folder beside `tools/run-sort/`. `bought-annuity.js` calls no `t()`, so it doesn't join `SCRIPTS` in `tools/i18n/i18n-lib.mjs`. It loads **before `inputs.js`** on both pages, right after `i18n.js` (and `quota.js` on `index.html`), because `inputs.js` delegates `PURCHASE_FIELDS`/`purchaseTaken` to it when it runs. `PagesTests` checks that order.

## Design

### 1. The module (`bought-annuity.js`; FR-002, FR-005, FR-008 to FR-012, FR-017)

A plain IIFE assigning `window.BoughtAnnuity`, loaded in Node by `vm` like `run-sort.js`. It has no `document`, no `I18n`, no `t(` and no text. Full signatures are in [contracts/bought-annuity.md](contracts/bought-annuity.md), and the shapes are in [data-model.md](data-model.md). In short:

- **`FIELDS` and `took(decision)`.** `FIELDS` is the map formerly called `PURCHASE_FIELDS`, from balance field to the decision's `source` property. `took(decision)` gives every field's amount: zeros without a purchase, everything from Tax Deferred when the decision has no `source`, and otherwise `source[FIELDS[f]] ?? 0`. This is exactly `Inputs.purchaseTaken` today. `inputs.js` keeps exporting `PURCHASE_FIELDS` (now `BoughtAnnuity.FIELDS`) and `purchaseTaken(decision, field)` (now `BoughtAnnuity.took(decision)[field]`), so `optimal.js` and `app.js` callers don't change.
- **`addBack(value, amount)`** is `cents((Number.isFinite(value) ? value : 0) + amount)`. A blank field (`parseNumber` gives `NaN`) counts as 0. For a finite `value`, the result equals `optimal.js`'s `cents(parseNumber(x) + taken(f))`. That is what makes the request after Remove identical (FR-005, SC-002), and the Node test pins it.
- **`giveBack(balances, took)`** returns a copy with `addBack` applied to each field that took more than 0. Other fields are unchanged, so a blank stays blank where nothing comes back.
- **`cleanStart(request, rowMarks)`** never mutates its input:
  - `rowMarks` lines up with `request.annuities` (`null` for a visitor's own row).
  - It returns a copy without the marked annuities, with the five balances given back by `total(rowMarks)` and every other field as it was.
  - With no marks it returns a copy equal to the input.
- **Marks:**
  - `fromResult(optimum)` gives the marks for the rows `applyOptimized` adds, in its order: the plan-start purchase (amount > 0) first, with `took(purchase)`, then one per `arrivalPurchases` entry with `none()`.
  - `fromHandoff(handoff)` gives the marks for `handoff.annuities`. They are all `null` when `boughtFrom` is missing (an older hand-off: US5.3). Otherwise the entry without `paidWith` gets the normalized `boughtFrom` and the rest get `none()`.
- **`forget(took, fields)`** zeroes those fields (FR-017).
- **`byAccount(took)`** gives `[{ account: 'taxDeferred'|'brokerage'|'roth', amount }]` with each account's fields summed, keeping only amounts over 0.5, in that order. It feeds the runner's mark text (FR-007).

### 2. The Optimal page (`optimal.html`, `optimal.js`; FR-001 to FR-006, FR-011, FR-018; US1, US2)

**Markup (`optimal.html`):**
- On the Annuity tab, right after `#annuity-status`: `<button type="button" class="secondary-button span-all" id="remove-bought" data-i18n="optimal.annuity.remove" hidden>Remove the Optimizer's annuity</button>`. It has no `data-requires` (FR-018), and the existing test listing the tab's `data-requires` stays `annuity, annuity-gender, annuity-gender`.
- `#annuity-status` gets `tabindex="-1"`, so focus can land on it (US1.4).
- Each balance note becomes `<p class="subgroup-hint purchase-note" id="td-purchase-note" hidden><span class="purchase-note-text"></span> <button type="button" class="link-button purchase-note-remove" data-focus="initialTaxableBalance" data-i18n="optimal.annuity.remove">Remove the Optimizer's annuity</button></p>`. The Brokerage note uses `data-focus="brokerage"` and the Roth note `data-focus="roth"`. The existing `id="td-purchase-note" hidden` assertions still match.

**State (`optimal.js`):**
- `bought` keeps its meaning: the purchase the inputs show.
- `purchaseRemoved` (new, a page flag) is true after Remove and until the next result or teaser. `applyPurchase` sets it false.
- `running` (new) is true from the submit handler's start to its `finally`, each change followed by `renderPurchaseNotes()`, so Remove is hidden while Find optimal works and offered again if the run ends without a result (spec edge cases).

**`removePurchase(from)`**, called by `initRemovePurchase()`'s delegated click on `optimalForm` for `#remove-bought` and `.purchase-note-remove`. Both are native buttons, so Enter and Space click them.
1. If `!purchaseShown() || running`, return. `purchaseShown()` (new) is `bought?.decision?.amount > 0 || (bought?.arrivals.length ?? 0) > 0`. `bought` alone isn't enough: `applyPurchase` also keeps a decision whose `amount` is 0 (none helped at the plan start), and that shows no purchase (US1.5).
2. For each field in `Inputs.PURCHASE_FIELDS` whose `taken(field) > 0`:
   - set the field to `formatWithCommas(String(BoughtAnnuity.addBack(parseNumber(value), taken(field))))`;
   - dispatch `input` (bubbling), as `applyPurchase` does, so the totals follow.

   Then call `Inputs.refreshAccountTotals(optimalForm)`. Brokerage's sale tax is already inside `fromBrokerageBasis`/`fromBrokerageGain`, so nothing else is added (FR-002).
3. Put the Annuity tab back in its no-purchase state (FR-003):
   - `annuityInvestment` and `annuityMonthlyAmount` to `'0'`;
   - `boughtCola.checked = false`;
   - `annuityTaxDeferred.checked = annuityTaxDeferred.defaultChecked`.

   The money-arriving rows aren't touched.
4. Set `bought = null` and `purchaseRemoved = true`, then call `renderPurchaseNotes()` and `render()`. With `bought` null, `readRequest` adds nothing: an unedited field sends the same value as before Remove, and an edited one is sent as it stands (FR-005, US2.2, US2.4).
5. Move focus. From `#remove-bought`, focus goes to `#annuity-status`. From a note, it goes to that note's field: `initialTaxableBalance`, or for `brokerage`/`roth` the first visible of the basis field and the account's total (`initialBrokerageBasis`/`brokerageTotal`, `initialRothBasis`/`rothTotal`), since a visitor who lost Plus in another tab sees totals.

**`renderPurchaseNotes()`:**
- When `purchaseRemoved`:
  - `#annuity-not-yet` and `#annuity-off` are hidden;
  - `#annuity-status` is shown with `t('optimal.annuity.removed')`;
  - `#bought-arrivals` is hidden.

  This still holds after a run that ends in errors or stops (edge case: "the removed state stays").
- Otherwise it behaves as today.
- In both cases, `#remove-bought` is hidden unless `purchaseShown() && !running`.

**`renderBalanceNotes()`:**
- It writes into each note's `.purchase-note-text`, not the note's `textContent`, which would wipe the button.
- The text is today's sentence plus `t('optimal.purchaseNoteEdit')`: an edit counts as what's left and the purchase is added back, so to type the full balance, remove the Optimizer's annuity first (FR-006, US2.5).
- Each note's button is hidden while `running`.

**`renderCard(optimum)`** adds `<p><em>${t('optimal.purchaseRemoved')}</em></p>` after the purchase lines while `purchaseRemoved` (FR-004). The line goes with the next result, because `applyPurchase` clears the flag before `render()`. A teaser card has no purchase to remove, since the teaser calls `applyPurchase(null)`.

**Language switch:** the `i18n:change` handler already calls `render()` and `renderPurchaseNotes()`, both of which read the flags (US1.6).

**Run in Scenario runner:** it is unchanged apart from the addition (FR-004, FR-011). `simulatorHandoff` still builds from `lastRequest` and the result, and it adds `boughtFrom: BoughtAnnuity.took(bought)`, where `bought` is that function's own local, the plan-start decision or `null`. The field is always written (all zeros without a plan-start purchase), so its presence tells the runner the hand-off is new. The hand-off stays `version: 3`.

### 3. The Scenario runner (`index.html`, `app.js`, `gordon.js`; FR-007 to FR-010, FR-012, FR-017, FR-018; US3 to US5)

**Markup (`index.html`):** the row template gets `<p class="annuity-optimizer-mark subgroup-hint span-all" aria-live="polite" hidden></p>` right after the `<legend class="annuity-row-head">`. The row's existing Remove button is unchanged (no `data-requires`: FR-018).

**State (`app.js`):** `const optimizerMarks = new WeakMap()` maps a row element to `{ took }`. Keying by element means:
- the mark follows its row through `renumberAnnuities` (FR-007);
- `clearAnnuities` (hand-off, shared link) drops every mark without giving anything back (FR-008);
- a removed row's mark is gone with it.

Helpers:
- `rowMarks()` is `annuityRows().map((row) => optimizerMarks.get(row) ?? null)`, in the same order as `annuityRequest()`.
- `markRows(rows, marks)` sets `optimizerMarks` for each pair whose mark isn't `null`, then calls `renderOptimizerMark(row)`.
- `releaseOptimizerMark(row)` deletes the mark and re-renders.
- `renderOptimizerMark(row)` shows `.annuity-optimizer-mark` while the row is marked, with `t('runner.annuity.optimizerMark')`, followed by `t('runner.annuity.optimizerGivesBack', { amounts })` when `BoughtAnnuity.byAccount(took)` isn't empty. `amounts` joins the parts with `t('runner.annuity.optimizerAnd')`. Each part comes from one of three literal keys, `runner.annuity.backTo.taxDeferred`/`.brokerage`/`.roth` (`{amount} to Tax Deferred`...), chosen through a small object of quoted key strings, because the i18n test only accepts literal keys. Otherwise the line is hidden.
- `initAnnuity`'s `i18n:change` listener also re-renders every row's mark.
- `giveBackToBalances(took)` reads the five fields with `parseNumber`, applies `BoughtAnnuity.giveBack`, and writes back only the fields that changed (`formatWithCommas`, dispatching a bubbling `input`). It then calls `updateBalanceTotals()` and `Inputs.refreshAccountTotals(form)`.

**Edits release the mark** (FR-007; [research §4](research.md)). `initAnnuity` adds `input` and `change` listeners on `#annuity-rows` that call `releaseOptimizerMark(e.target.closest('.annuity-row'))` only when `e.isTrusted`. The `.annuity-rate-use` click branch also releases before `useAnnuityRate`.
- These count as edits: typing in Return or Investment, the SPIA/DIA radios, the Payments start and Purchase dates, Paid with, the tax-deferred box and the COLA box. All are trusted events. The COLA click is trusted, and its re-pricing is part of that same edit.
- These don't count:
  - `paywall.js`'s locks (`dispatchEvent`, untrusted);
  - `fillAnnuityRow` (property sets);
  - `updateAnnuityRow` moving a date into range when the Plan start date or Horizon changes (property sets on a row, from an event on another field);
  - `initAnnuityCola`'s and `useAnnuityRate`'s synthetic `input` on the payment;
  - the suggested rate refreshing (`renderAnnuityRate` writes only text).

**Remove** (the existing `.annuity-remove` branch). It reads `optimizerMarks.get(row)` before `row.remove()`, then calls `renumberAnnuities()`. If the row was marked, it calls `giveBackToBalances(mark.took)`. Focus goes to Add annuity, as today (FR-008, US3.1 to US3.4). An unmarked row changes no balance.

**Losing `annuity`** (FR-012). `paywall.js` locks the rows first, firing untrusted `input`/`change` on their controls, which leave the marks in place. `dropWhenLocked` then gives back `BoughtAnnuity.total(rowMarks())` with `giveBackToBalances`, then calls `clearAnnuities()`. `Inputs.initAccountTotals` registered its `paywall:change` listener earlier (`refreshAccountTotals` runs first), so `giveBackToBalances` calls `Inputs.refreshAccountTotals(form)` again, and a Free visitor's totals show the entered balances.

**Optimize** (`initOptimize`; FR-009, FR-010, US4):
1. `const marks = rowMarks()`, `const leftOut = annuityRows().filter((row, i) => marks[i])`, and `const request = BoughtAnnuity.cleanStart(runRequest(), marks)`. Only today's fields are sent, with the marked rows left out and their amounts added back, so the Optimizer neither counts them toward the cap of three nor buys on top of them.
2. The form isn't touched while it works. On errors, a refusal, a failure or a stop, it returns as today, so rows, marks and balances are exactly as before (US4.4).
3. On a result, `applyOptimized(optimum, request, leftOut)`:
   - It removes every row in `leftOut` still on the form ([research §5](research.md)) and calls `renumberAnnuities()`.
   - It sets the five balances to `request[field] − took(purchase)[field]`, as today. This now happens also when nothing was bought but rows were left out, so the balances are those sent (US4.6).
   - It adds the new rows through `addHandoffAnnuities`, which now returns the rows it added, and calls `markRows(rows, BoughtAnnuity.fromResult(optimum))`.
   - Removing first frees the slots, so the new rows follow the user's own and Add annuity follows the rows really on the form (US4.3).
   - With no marks and no purchase, it doesn't touch the balances, as today.
4. The teaser path is unchanged. Free has no rows, and FR-012 has already given back any marked rows.

Run, Optimize Social Security and Share scenario still read `runRequest()` / `view.request` as the form shows them (US4.5).

**The hand-off** (FR-011, US5). `applySimulatorHandoff` keeps `clearAnnuities()` and then `addHandoffAnnuities(h.annuities)`, and now calls `markRows(rows, BoughtAnnuity.fromHandoff(h))`. A hand-off without `boughtFrom` gives all `null`, so its rows are ordinary rows as today. The balances come from the hand-off itself, and nothing is given back.

**Gordon** (FR-017). `app.js` gets a global `optimizerBalancesFilled(fields)`. It replaces each mark's `took` with `BoughtAnnuity.forget(took, fields)` and re-renders the marks; the marks themselves stay, so the next Optimize still leaves those rows out.
- In `gordon.js`'s `page.apply`, `setTaxDeferred` calls `optimizerBalancesFilled(['initialTaxableBalance'])` when its `setMoney` filled the field (not locked).
- `setRoth` and `setBrokerage` call it with the account's basis and gain fields. For Free that's harmless, since Free never has marks.
- `gordon.js` already uses `app.js` globals (`ssShareOnDate`). `gordon-script.js` and its test don't change.

### 4. Text (FR-014)

| Key | Where | English (Spanish in `es.json`) |
|---|---|---|
| `optimal.annuity.remove` | static, `optimal.html` (the tab button and the three note buttons) | Remove the Optimizer's annuity |
| `optimal.annuity.removed` | `en.json`, status line | You removed the Optimizer's annuity: your balances are back to what you entered. Select Find optimal to decide again. |
| `optimal.purchaseRemoved` | `en.json`, card line | You removed the annuity from your inputs. This recommendation still includes it. Select Find optimal to decide again from your own balances. |
| `optimal.purchaseNoteEdit` | `en.json`, after each balance note | If you change this field, the change counts as what's left after the purchase, and the purchase is added back to it. To type your full balance, remove the Optimizer's annuity first. |
| `runner.annuity.optimizerMark` | `en.json`, row mark | Added by the Optimizer. |
| `runner.annuity.optimizerGivesBack` | `en.json` | Remove gives back {amounts}. |
| `runner.annuity.optimizerAnd` | `en.json` | " and " |
| `runner.annuity.backTo.taxDeferred` / `.brokerage` / `.roth` | `en.json` | {amount} to Tax Deferred / Brokerage / Roth |

Static keys go only in the HTML and `es.json`, and script keys in `en.json` and `es.json`, as the i18n test requires. Then run `node tools/i18n/review-sheet.mjs`. The exact wording may be polished in implementation if the meaning stays the same. No `PagesTests` assertion pins English text.

### 5. Verification

- **Node test** (`tools/bought-annuity/bought-annuity.test.mjs`): every rule in the contract, including the request identity, blank and 0 fields, Brokerage's tax never added twice, Roth gain only, the clean start with mixed own and marked rows, the two marks a result gives, old and new hand-offs, and `forget`. Cases are listed in tasks.md (T002).
- **`PagesTests`:**
  - `bought-annuity.js` loads after `i18n.js` and before `inputs.js` on both pages, and has `window.BoughtAnnuity` but no `document`, no `I18n` and no `\bt\(`.
  - `inputs.js` uses `BoughtAnnuity.took(`.
  - The Optimal page's `#remove-bought` (a `type="button"` with `data-i18n`, `hidden`, no `data-requires`), the `.purchase-note-remove` buttons, and `#annuity-status` with `tabindex="-1"`.
  - The row template's `.annuity-optimizer-mark`.
  - The pages' calls: `optimal.js` has `BoughtAnnuity.addBack(` and `boughtFrom: BoughtAnnuity.took(`; `app.js` has `BoughtAnnuity.cleanStart(`, `BoughtAnnuity.fromResult(`, `BoughtAnnuity.fromHandoff(`, `BoughtAnnuity.giveBack(` and `isTrusted`; `gordon.js` has `optimizerBalancesFilled(`.
  - Single-line substrings only, since CI reads LF.
- **FR-013:** the existing server, Optimizer and engine tests pass unchanged, and `git diff origin/master --stat` shows no `.cs` file outside `MonteCarloSimulation.Web.Tests`.
- **Manual:** focus, keyboard, the language switch, paywall locks, the hand-off, Gordon and the double-count check (SC-004), as Plus on both pages ([quickstart.md](quickstart.md)).

## Complexity Tracking

None: no constitution violations.

## Analysis (2026-12-18, `/speckit-analyze`)

**Coverage**:
- Every FR-001 to FR-018 and SC-001 to SC-006 maps to at least one task.
- Every manual item in the spec's testing note (focus, keyboard, language, paywall locks, the hand-off, Gordon, SC-004) maps to a quickstart step.
- No constitution conflicts.

**Fixed in plan and tasks:**
1. **Remove showed with no purchase.** `bought` is also set for a decision whose `amount` is 0, when none helped at the plan start. A new `purchaseShown()` decides Remove's visibility (US1.5).
2. **Quickstart step 16 used a tier change to show paywall locks don't release marks.** Losing `annuity` drops the rows, so that couldn't work. The step now refreshes the suggested rate instead, and paywall locks are checked through step 22's give-back, which only works if the locks' untrusted events left the marks alone. Plan §3 says so.
3. **`running` was set after the submit handler's `await`.** It is now set at the start, beside `optimalSubmit.disabled`.
4. **Phase 5's independent test listed the Gordon step.** That step needs Phase 6's clean start, so it moved there.

**For the owner, no spec change needed:** the spec's background says CLAUDE.md still describes a purchase after money arrives as lowering its row (`arrivalTaken`/`paidWith: arrivalN`). On this branch that text is already gone (research §11). FR-016's correction is a check (T029), plus the new description.
