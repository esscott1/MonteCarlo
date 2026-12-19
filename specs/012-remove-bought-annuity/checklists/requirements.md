# Specification Quality Checklist: Remove the annuity the Optimizer added, to re-run it from a clean start

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-18
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- The background ("What happens today") was checked on the local web app as a Plus visitor with each page's defaults on 167 markets: the Optimal page already re-runs from the entered balances but offers no way to undo a purchase, and an edited lowered balance is counted twice; the runner's Optimize rows are removable but give no money back, and a second Optimize treats them as the user's own annuities.
- The open points were settled with defaults chosen for the owner (the spec's Clarifications), each to confirm at the spec gate.
- As in this project's other specs, a few names are kept where they make a requirement testable (the `annuity` feature, Consider buying an annuity, Run in Scenario runner, the cap of three). They name what the user sees or the existing contract, not how it's built.
- FR-013 and SC-005 keep the engine, the Optimizer and the server out of scope; the plan should confirm that the Optimizer's result already carries what each balance gave (it does today for the plan-start purchase) so no response change is needed.
- Reviewed 2026-12-18 (spec.md, "Review notes"): the background checked against the code; the Brokerage tax, blank fields, what counts as editing a runner row, when money is given back, Gordon's balances (FR-017), tiers (FR-018) and the hand-off's optional addition made explicit; each requirement mapped to Node tests of a DOM-free script, `PagesTests`, the i18n test or a manual browser check. Verdict: APPROVED.
