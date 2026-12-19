# Implementation Plan: Remove the annuity the Optimizer added, to re-run it from a clean start

**Branch**: `feature/134-remove-bought-annuity` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: the spec, cut back by the owner to a Remove button on the Optimal page (2026-12-18). This replaces the earlier plan for both pages.

## Summary

A Remove button on the Optimal page's Annuity tab. All in `optimal.js` and `optimal.html`, plus two i18n keys. No new script and no Core, Optimizer, server or Scenario runner change.

## How the page works today

- `optimal.js` keeps `bought = { decision, full, arrivals }`, where `full` is the request the result came from (the balances entered).
- `applyPurchase` writes `full[field] - taken(field)` into each field of `Inputs.PURCHASE_FIELDS` and dispatches `input` events.
- `readRequest` adds `taken(field)` back onto each balance field; `taken` reads `bought?.decision`, so with `bought = null` nothing is added back.
- `renderPurchaseNotes` draws the Annuity tab's status line and the arrivals list, and calls `renderBalanceNotes` for the three balance notes.

## Design

1. **Markup**: `<button type="button" id="annuity-remove" data-i18n="optimal.annuity.remove" hidden>Remove this annuity</button>` after `#annuity-status` on the Annuity tab of `optimal.html`, styled with an existing secondary-button class from `styles.css`.
2. **Remove handler** (in `optimal.js`):
   - write `cents(bought.full[field])`, formatted with commas, into each `Inputs.PURCHASE_FIELDS` field, dispatch `input` as `applyPurchase` does, and call `Inputs.refreshAccountTotals(optimalForm)`;
   - set `bought = null` and a module flag `removed = true`;
   - clear the Annuity tab fields as `applyPurchase` does with no purchase (investment 0, payment 0, COLA unticked, tax-deferred ticked);
   - call `renderPurchaseNotes()`.
3. **Showing it**: in `renderPurchaseNotes`, the button shows when `bought` holds a plan-start purchase with `amount > 0` or any arrivals. While `removed` is true (and a result is shown), the status line shows `optimal.annuity.removed` ("Annuity removed: the balances are back to what you entered. Find optimal will decide again.") and the arrivals list is hidden. `removed` goes back to false in `applyPurchase` (each new result).
4. **Unchanged**: `view`, the card, the table, the curve and Run in Scenario runner still read the result as found.

## Files

- `MonteCarloSimulation.Web/wwwroot/optimal.html`: the button.
- `MonteCarloSimulation.Web/wwwroot/optimal.js`: `removed`, the handler, `renderPurchaseNotes`.
- `MonteCarloSimulation.Web/wwwroot/i18n/en.json`, `es.json`: `optimal.annuity.remove`, `optimal.annuity.removed`.
- `MonteCarloSimulation.Web.Tests/PagesTests.cs`: the button's markup.
- `docs/i18n-review.csv`: regenerated.
- `CLAUDE.md`: one sentence on Remove in the Optimal page's "Re-running starts over" passage.

## Implementation notes

- `optimal.annuity.remove` is in `es.json` only: it's static page text (the button's `data-i18n` in `optimal.html`, whose English is the source), and the i18n test refuses a static key in `en.json`. `optimal.annuity.removed` (from `t()`) is in both.
- The handler reuses `applyPurchase(null, bought.full)`, which already writes the full balances (with no decision nothing is taken), clears the Annuity tab's fields and sets `bought = null`; it then sets `removed` and redraws.
- One small rule in `styles.css` (`#annuity-remove { justify-self: start; }`): the button spans the tab's grid on its own line (`span-all`), and a grid item would otherwise stretch to the full width.
