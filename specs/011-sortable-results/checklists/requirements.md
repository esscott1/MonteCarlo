# Specification Quality Checklist: Sort the Scenario runner's results table by clicking a column heading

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

- The open points were settled with defaults chosen for the owner (the spec's Clarifications), each to confirm at the spec gate.
- Checked against the code on `feature/132-sortable-results` (from `origin/master` at `edda9ad`): `renderPerRunTable` in `app.js` draws the eight columns the spec lists, each from a per-run figure the page already receives (`RunSummary`'s derived stats); `FreeRunView` trims only year-level tax detail and the per-run Medicare total, none of which is a column, so no column hides a value from Free. The Iterations field allows 1-99 runs. `renderView` redraws the results on a language or tier change and closes open runs; `initRunToggles` builds a year table on its first open.
- As in this project's other specs, one name is kept where it makes a requirement testable: `aria-sort`, the accessibility state the sorted heading reports. It names the contract, not how it's built.
- Spec review (2026-12-18): re-checked against the code and approved. It sorts by the number as each cell shows it, describes a failed run's Ending Balance as the table shows it, makes the accessibility rules match what a screen reader actually does (`aria-sort` is spoken in the screen reader's own language), makes the speed bound measurable by hand, and adds a *How it's verified* section that splits the requirements between a Node test of the ordering, `PagesTests`, the i18n test and the manual browser check. See the spec's Review notes.
