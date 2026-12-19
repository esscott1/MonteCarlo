# Research: removing the Optimizer's annuity

Every decision below was checked against the code on this branch, after merging `origin/master` (PR #133): `optimal.js`, `optimal.html`, `inputs.js`, `app.js`, `index.html`, `gordon.js`, `paywall.js`, `scenario-link.js`, `PagesTests.cs` and `tools/i18n/`.

## 1. Where the bookkeeping lives

- **Decision**: a new script with no DOM and no text, `bought-annuity.js` (`window.BoughtAnnuity`), tested by `tools/bought-annuity/bought-annuity.test.mjs` (Node, `vm`), like `run-sort.js`. It takes over `inputs.js`'s `PURCHASE_FIELDS` and `purchaseTaken` rule (as `FIELDS` and `took`). `inputs.js` keeps both exports by delegating, so it has to load before `inputs.js` on both pages.
- **Rationale**: the spec's testing note asks for the add-back arithmetic, the give-back rules, the clean-start request, the marks and the hand-off reading to be tested without a browser. `inputs.js` touches the DOM and calls `t()`, so it can't load in Node. Moving the purchase-field map into the module means one copy of the rule decides both what the pages lower and what they give back, so the two can't drift.
- **Alternatives considered**:
  - Leave the map in `inputs.js` and give the module a copy. Rejected: two copies of one rule, which a test would have to keep equal.
  - Put the module after `inputs.js` and pass `Inputs.purchaseTaken` in. Rejected: the Node test couldn't check that a decision's `source` maps to the right fields.

## 2. The Optimal page's state after Remove

- **Decision**: Remove writes the full balances into the fields, sets `bought = null`, and sets a page flag, `purchaseRemoved`, which the next `applyPurchase` (result or teaser) clears. A `running` flag hides Remove while Find optimal works.
- **Rationale**:
  - `readRequest` already adds `taken(field)`, which is 0 when `bought` is null. So with no other edits, the request after Remove is the same number: the field's `cents(left + taken)`, plus 0. An edited field is sent as it stands (FR-005, US2.2, US2.4), with no change to `readRequest`.
  - The card is drawn from `view.optimum`, not from `bought`, so it stays (FR-004).
  - `simulatorHandoff` takes the decision from `view.optimum`, so Run in Scenario runner still hands over the result as found.
  - The flag sits on the page, not on `view`, because a run that ends in errors replaces `view` and the spec keeps the removed state then.
- **Alternatives considered**:
  - Keep `bought` with a `removed` field and teach `readRequest` to skip it. Rejected: more branches for the same result.
  - Put the flag on `view`. Rejected: an errored run would lose it, and the Annuity tab would fall back to "Nothing considered yet".

## 3. Runner marks: where they're kept

- **Decision**: a `WeakMap` from row element to `{ took }` (`optimizerMarks` in `app.js`).
- **Rationale**: the mark belongs to the row, not its place (FR-007), and `renumberAnnuities` rewrites names and titles by place. Keying by element makes a mark follow its row. `clearAnnuities` (hand-off, shared link) and a row's Remove drop the mark with the element, with nothing given back unless the page does it explicitly (FR-008).
- **Alternatives considered**:
  - An array by row index. Rejected: it breaks when another row is removed.
  - JSON in a `data-` attribute. Rejected: it works, but puts amounts in the DOM, and a cloned template could carry one by mistake.

## 4. Telling a visitor's edit from the page's own changes

- **Decision**: a row's mark ends on any `input` or `change` event in the row with `event.isTrusted`, and on a click of its Use this rate button (handled in the existing click branch, before `useAnnuityRate`).
- **Rationale**:
  - The spec counts every control the visitor changes, the COLA box and its re-pricing and Use this rate included, and nothing the page does.
  - Every change the page makes to a row is either a property set or a synthetic `dispatchEvent`, so `isTrusted` is false. That covers `fillAnnuityRow`, `updateAnnuityRow` moving dates into range, `initAnnuityCola`'s re-priced `input`, `useAnnuityRate`'s `input`, and `paywall.js`'s lock events (`input` and `change`, paywall.js lines 132-133).
  - A visitor's typing, clicks, keyboard and date pickers are trusted.
  - Use this rate is a button click, not an input event, so it's caught explicitly.
- **Alternatives considered**:
  - Set a "page is changing this" flag around each programmatic change. Rejected: paywall.js is another module, and every future change would have to remember it.
  - Compare the row's values with what was filled in. Rejected: an edit back to the same value, and the page's own date moves, would read wrongly.

## 5. The runner's Optimize: what goes and when

- **Decision**:
  - When Optimize is pressed, the page captures the marks and the marked rows (`leftOut`) and sends `BoughtAnnuity.cleanStart(runRequest(), marks)`.
  - The form changes only on a result. Then every row in `leftOut` still on the form is removed, the balances are set to the sent ones less what the result bought (also when it bought nothing, if any rows were left out), and the new purchases are added and marked after the visitor's own rows.
  - A failed, refused or stopped Optimize returns before touching anything.
- **Rationale**:
  - FR-009/FR-010 and US4.
  - Removing before adding frees the slots that `addHandoffAnnuities` counts (`MAX_ANNUITIES - annuityRows().length`).
  - Inputs stay editable while Optimize works. A row the visitor edits or removes meanwhile was still left out of the request, so the result describes a plan without it. Removing every left-out row keeps the form equal to the plan the result describes, and a row removed meanwhile has already given its money back, which the result's balances replace anyway.
  - This is rarer than anything the spec lists, and it is recorded here so the implementer doesn't have to guess.
- **Alternatives considered**:
  - Strip the marked rows from the form before sending. Rejected: it breaks FR-010's "a failed, refused or stopped Optimize leaves the form exactly as it was".
  - Keep a row edited during the run. Rejected: its money would be both in the balances and in the row.

## 6. What the hand-off adds

- **Decision**: a top-level optional `boughtFrom` on hand-off version 3. It holds the five balance fields' amounts that the plan-start purchase took (`BoughtAnnuity.took(decision)`), all 0 when it bought nothing at the plan start, and it is always written by this version of `optimal.js`. Its presence marks the hand-off's rows: the plan-start entry (no `paidWith`) with `boughtFrom`, and each purchase after money arrives with nothing taken.
- **Rationale**:
  - FR-011, US5.
  - A field on the plan-start annuity entry alone couldn't tell a new hand-off with only purchases after money arrives from an older one, and US5.3 needs an older hand-off's rows to stay ordinary.
  - It's additive, like `saleTax` and `userMix` before it, so the version stays 3.
- **Alternatives considered**:
  - A version 4. Rejected: nothing else changes, and versions 2 and 3 would both still need reading.

## 7. Gordon's balance fills (FR-017)

- **Decision**: `gordon.js`'s `page.apply` calls a global `optimizerBalancesFilled(fields)` (defined in `app.js`) after `setTaxDeferred`, `setRoth` and `setBrokerage` fill their fields. It zeroes those fields in every mark's `took` (`BoughtAnnuity.forget`) and re-renders the marks. The marks themselves stay.
- **Rationale**:
  - A field the visitor types into keeps the "what's left" rule, while one Gordon fills holds the full balance.
  - Both fire the same `input`/`change` events (Gordon's are synthetic, but so are the page's own), so the page can't tell them apart by listening. The page layer has to say so.
  - `gordon.js` already calls `app.js` globals (`ssShareOnDate`).
  - `gordon-script.js`, the engine, doesn't change, and neither does its test.
- **Alternatives considered**:
  - A custom DOM event. Rejected: it does the same thing less directly.
  - Treat every synthetic balance change as a full balance. Rejected: `applyOptimized` and the give-back are synthetic too.

## 8. Losing `annuity` (FR-012) and listener order

- **Decision**: `dropWhenLocked` gives back the marked rows' total, then clears the rows, then calls `Inputs.refreshAccountTotals(form)` again.
- **Rationale**: `Inputs.initAccountTotals` (called before `initAnnuity`) registers its `paywall:change` listener first, so Free's account totals are refreshed before the balances change. Refreshing again after the give-back makes the Free totals show the entered balances.

## 9. The mark's text and the i18n test

- **Decision**: the mark is `runner.annuity.optimizerMark`, plus `runner.annuity.optimizerGivesBack` with `{amounts}`. Its parts come from three literal keys, `runner.annuity.backTo.taxDeferred`/`.brokerage`/`.roth`, joined by `runner.annuity.optimizerAnd`.
- **Rationale**: `tools/i18n/i18n.test.mjs` requires each `t('…')` key to be literal or quoted in the script, and each `en.json` key to be used. A key built as `'runner.annuity.backTo.' + account` would fail both tests unless its prefix were added to `DYNAMIC_PREFIXES`, which is meant for enum-like families. Quoted keys in a small lookup object pass. The existing `runner.purchase.source.*` keys read "Tax Deferred money", which suits a different sentence.

## 10. Focus after Remove (FR-015, US1.4)

- **Decision**:
  - The Optimal page's tab button sends focus to `#annuity-status`, which gets `tabindex="-1"`.
  - A note's button sends focus to the balance field under that note: the first visible of the basis field and the total for Brokerage and Roth.
  - The runner's row Remove keeps focus on Add annuity, as today.
- **Rationale**: the note and its button hide after Remove, so focus has to move to something visible. A visitor who lost Plus in another tab sees totals instead of basis and gain.

## 11. CLAUDE.md's stale text

- **Finding**: on this branch, after the merge, `CLAUDE.md` no longer contains `arrivalTaken`, `arrival-purchase-note`, `arrivalRowsChanged` or a "paid with that row" description. It already says purchases after money arrive are listed on the Annuity tab and take nothing from the balances, and that the retired `arrival1`-`arrival3` are refused. The spec's background line about it predates that.
- **Decision**: the documentation task (FR-016) greps for those words in `CLAUDE.md` and `README.md` and corrects anything left, then describes the new behaviour.
