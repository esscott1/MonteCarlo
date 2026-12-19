# Feature Specification: Remove the annuity the Optimizer added, to re-run it from a clean start

**Issue**: #134 (https://github.com/esscott1/MonteCarlo/issues/134)

**Feature Branch**: `feature/134-remove-bought-annuity`

**Created**: 2026-12-18

**Status**: Approved, cut back by the owner to a Remove button on the Optimal page (2026-12-18)

## Background

When a result on the Optimal page buys an annuity, the page puts the purchase into the inputs: each balance it was paid from shows what's left (Tax Deferred shows 0 after a $1M Tax Deferred purchase), with a note under it, and the Annuity tab shows what was bought. Nothing on the page removes it.

## Clarifications

### Session 2026-12-18

- Q: What is in scope? → A: A way to remove the annuity the Optimizer added to the inputs, on the Optimal page, after it gives its answer (owner, 2026-12-18). The Scenario runner, the hand-off and Gordon are out of scope. An earlier, larger version of this spec covered them and was cut back by the owner.
- Q: What does Remove take away? → A: Everything the last result's purchase put into the inputs: the lowered balances and their notes, the Annuity tab's purchase, and the list of purchases after money arrives.
- Q: What happens to the result card? → A: It stays as found until the next run.

## User Scenarios & Testing

### User Story 1 - Remove the Optimizer's annuity (Priority: P1)

After a result that bought an annuity, the user removes it from the inputs, changes other inputs and runs the Optimizer again.

**Acceptance Scenarios**:

1. **Given** a result that bought a $1M annuity with Tax Deferred money (Tax Deferred showing 0 with a note), **When** the user selects Remove on the Annuity tab, **Then** Tax Deferred shows the $1M entered, the note is gone, the Annuity tab shows no purchase, and a status line says it was removed.
2. **Given** an after-tax purchase paid from Brokerage and Roth, **When** the user selects Remove, **Then** Brokerage and Roth show the amounts entered before the run and their notes are gone.
3. **Given** Remove was selected, **When** the user changes other inputs and selects Find optimal, **Then** the run starts from the balances entered, and the Optimizer decides afresh whether to buy.
4. **Given** a result with no purchase, **Then** Remove isn't shown.

### Edge Cases

- A Free visitor sees the teaser card, not a purchase, so Remove never shows for them.
- Changing the language keeps the removed state, with its status line in the new language.
- A purchase only after money arrives changes no balance; Remove still clears the Annuity tab's list.

## Requirements

### Functional Requirements

- **FR-001**: The Annuity tab MUST show a Remove button while the inputs hold a purchase from the last result (a plan-start purchase, or purchases after money arrives); hidden otherwise.
- **FR-002**: Remove MUST put each balance field back to the amount entered before the run, hide the balance notes, clear the Annuity tab's purchase fields and list, and show a status line saying the annuity was removed and Find optimal will decide again.
- **FR-003**: After Remove, Find optimal MUST send the balances as they then stand in the fields, with nothing added back.
- **FR-004**: The result card, the claiming-age table, the benefit curve and Run in Scenario runner MUST be unchanged by Remove.
- **FR-005**: No change to the engine, the Optimizer, the server, request formats, the Scenario runner or shared links.
- **FR-006**: Remove MUST be a real button reachable by keyboard.
- **FR-007**: New text in English and Spanish, with the review sheet regenerated.

## Success Criteria

- **SC-001**: After Remove, every balance field shows the amount entered before the run, to the cent.
- **SC-002**: All existing .NET and Node tests pass, plus the new check.

## How it's verified

- `PagesTests`: the button's markup on the Annuity tab (hidden by default, `type="button"`, its i18n key).
- The i18n test: the new keys exist in both languages.
- A manual browser check (quickstart.md).
