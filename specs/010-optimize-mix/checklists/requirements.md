# Specification Quality Checklist: Let the Optimizer choose the stocks/bonds/cash mix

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

- The open points were settled with defaults chosen for the owner (the spec's Clarifications), each to confirm at the spec gate. The owner's #126 answer ("keep the mix as my input") stands; this checkbox is the opt-in.
- As in this project's other specs, a few names are kept where they make a requirement testable: the request's field and error key (`optimizeMix`), the `optimizer-full` feature, `FreeTier.LockedSurvivalRange` as the pattern for the 403, and `AgesWeighed` for the claiming ages. They name the contract, not how it's built.
- The search design in the fourth clarification (10% coarse screen, 5% fine screen of the best 3, 2 finalists searched in full, then the purchase stages at the chosen mix and a whole-plan comparison with today's result: 2 × today's steps + ages + 2, 123 for the defaults) is a proposal the plan may refine within FR-005, FR-006, FR-009 and FR-010; the requirements fix the grid, the objective, never-worse-than-unticked, the exact progress and the run-time limit, not the screen's details.
- Bit-identical unticked results (FR-003, SC-002) are checked the way the repo already checks speed changes: seeded engine runs, the Optimal default result, the web test's byte-for-byte stream and the Strategy Lab's engine fingerprint.
- The run-time limit (FR-010, SC-003) is relative (4× the unticked run, measured together on the same machine), so it doesn't depend on the machine; the baseline figures are CLAUDE.md's after #124 and #125 (56 steps, about 2.7-2.8 s with purchases; 0.9 s for the 9 steps without).
- Reviewed 2026-12-18 (the spec's Review notes): approved after fixing the step count, the baseline, the never-worse comparison, the fresh-market check's definition and FR-002's 400.
