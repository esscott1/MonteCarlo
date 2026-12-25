# Research: Split CLAUDE.md into a short index plus per-area docs

Decisions for `plan.md`, each with what was checked. "The guide" is `CLAUDE.md` as it stands on `master` when coding starts (the spec's Terms); "the index" is the new root `CLAUDE.md`.

## R1. What Claude Code loads at session start (verified)

**Decision**: rely on no loading mechanism for area documents. They are plain Markdown files that an agent opens when the map sends it there. Only the root `CLAUDE.md` is loaded at start.

**What was verified, and how** (Claude Code 2.1.289, 2026-12-24):

1. The documentation page "How Claude remembers your project" (code.claude.com/docs/en/memory) says: `CLAUDE.md` and `CLAUDE.local.md` in the working directory and above load at launch, and so does `./.claude/CLAUDE.md`; a subdirectory's `CLAUDE.md` loads once Claude reads, writes or edits a file in that subdirectory; `@path` imports load with the file that imports them (up to four hops), and import parsing skips Markdown code spans and fenced code blocks; `.claude/rules/` files without `paths:` load at launch, and a rule with `paths:` loads when the Read, Write or Edit tool (or a single-file `cat`/`head`) touches a matching file, but not when a shell command such as `sed -i` changes it; if a rule's frontmatter doesn't parse, the rule loads at launch as if it had no `paths:`; an `AGENTS.md` is read only when there is no `CLAUDE.md`, and a subdirectory's `AGENTS.md` loads like its `CLAUDE.md` when that subdirectory has none.
2. An empirical test in a throwaway git repo in the scratchpad, with sentinel words in each file and `claude -p --model haiku` asked, without tools, to list the sentinels in its context:
   - At start it saw the root `CLAUDE.md`'s sentinel and an unscoped `.claude/rules/` file's sentinel; it did **not** see the sentinels of a plain file in a subfolder (`dev-guide/area.md`, named only in the index), of a `.claude/rules/` file with `paths: ["sub/**/*"]`, or of `sub/CLAUDE.md`.
   - With `@dev-guide/imp.md` written bare in the index it saw that file's sentinel at start; with `` `@dev-guide/area.md` `` in a code span it did not.
   - After it read `sub/file.txt` with the Read tool, both `sub/CLAUDE.md` and the `paths:` rule arrived in its context.

So a plain file under a root folder stays out of the start-up context as long as the index doesn't import it with a bare `@`, no `.claude/rules/` file (scoped or not) includes it, and it isn't named `CLAUDE.md`, `CLAUDE.local.md` or `AGENTS.md`.

**Alternatives considered**:
- *Path-scoped `.claude/rules/` files* (an area document loads itself when a matching code file is read). Rejected for now: it loads on Read/Write/Edit but not on Grep or shell edits, so an agent can still change an area without it; one bad frontmatter line silently puts a whole area document into every session's start (breaking SC-001 with no error); and the web area's files (`wwwroot/`) hold paid tiers, Gordon and i18n code too, so globs would load several documents at once. It can be added later as stubs pointing to the area documents; see the owner choices in `plan.md`.
- *Subdirectory `CLAUDE.md` files* in each project folder. Rejected: same partial-trigger problem, and paid tiers, Gordon, i18n and the agent pipeline don't map onto one folder each; `MonteCarloSimulation.Web/CLAUDE.md` would be about 45-50 KB loaded for any web file.
- *`@` imports from the index*. Rejected: imported files load at start, so the start-up context would not shrink (the documentation page says imports "don't reduce its context cost").

## R2. Where the area documents live

**Decision**: a new root folder, `areas/`, one Markdown file per area (`areas/<area>.md`), committed.

**Rationale**: the spec forbids `docs/`, which "stays local" (FR-008). A root folder is visible on GitHub and next to the code, where the reviewer agents look ("at the repo root or near the code under review"). The name matches the spec's term "area documents" and the map, so no reader confuses it with `docs/`. No Claude Code mechanism loads files from it (R1).

**Alternatives considered**: `guide/` (clashes with the spec's term "the guide", which means the old `CLAUDE.md`; a hand-off risk between agents); `dev-docs/` (two "docs" folders, one local and one committed, is exactly the ambiguity FR-008 forbids); `.claude/areas/` (works, but hides project documentation inside tool configuration, and `.claude/` is where Claude Code looks for its own configuration and auto-loaded files).

## R3. How many area documents, and which

**Decision**: ten, cut by heading and bullet lead-in (`plan.md`, "Content assignment"): `engine.md`, `engine-model.md`, `engine-cash-flows.md`, `optimizer.md`, `strategy-lab.md`, `web.md`, `paid-tiers.md`, `gordon.md`, `i18n.md`, `agent-pipeline.md`.

**Rationale**: the seven areas the issue names, plus the agent pipeline (its text is the Jira handlers and the Translations page, which the index's Spec Kit section already points to by name, "Agent pipeline"). The engine text is about 54 KB, the largest; split three ways along the guide's own headings (Core overview, components, timeline, result shape, quirks and non-determinism, about 12 KB; the simulation model's taxes, age gate, withdrawal order and conversions, about 17 KB; the cash-flow features, about 19 KB), so no engine read exceeds about 20 KB. Every Architecture bullet moves whole to one document, except the `MonteCarloSimulation.Web` bullet, which holds three other areas' text behind bold lead-ins (**Agent pipeline**, **Translations page**, **English/Spanish**) and is cut there.

**Alternatives considered**: one engine document (54 KB: most engine tasks would read twice what they need); finer web documents (the Scenario runner's text is one long run inside "**Pages:**"; cutting it mid-run is fragile and the web document is about 30 KB, fine to read on demand).

## R4. What stays in the index

**Decision**: the guide's sections up to and including Deployment, whole (What this is, Goal, Commands with the test-project paragraph and the Windows gotcha, Git branch hygiene, Spec Kit, Deployment), then the Architecture heading with its one-sentence project count, the map, a Terms section and the documentation rule. Whatever #138 adds to those sections stays with them.

**Rationale**: FR-001's list is exactly those sections. The test-project paragraph (about 2.2 KB) is borderline but sits inside Commands, says which tests guard what, and keeps "Commands stays whole" a simple rule; the budget allows it. The intentional quirks move to `engine.md` (they describe engine behaviour; one is about the Scenario runner's last-successful-run table, and `web.md` points to them), and the two reviewer agents' references are updated to say so.

**Size estimate**: the kept sections are 11,611 bytes today; the map (about 2.8 KB), Terms (about 0.3 KB) and documentation rule (about 0.8 KB) bring it to about 15.5 KB, leaving about 9 KB for #138's additions under the 25,000-byte SC-001 limit.

## R5. Map format

**Decision**: a three-column Markdown table under the Architecture heading (document link, what it covers, which changes should read it), one row per area document. Links are ordinary relative Markdown links (`[areas/engine.md](areas/engine.md)`), never a bare `@path`, so nothing is imported (R1).

## R6. Cross-area rules

**Decision**: each rule keeps its one home (where the guide has it), and every other area it governs gets a one-line pointer in a `## Rules from other areas` section at the top of its document, in a fixed form a script can check: `` `anchor` in [file](file) `` or `"Heading" in [file](file)`. The full list is `plan.md`, "Pointers". The two defined terms get a Terms section in the index: "the main page" moves there (one sentence, its scope reworded from "this file"); "the 82.5% spend" stays in its Optimizer clause (scope reworded) and the index points to it.

## R7. Building and checking the split

**Decision**: the implementer builds the index and area documents with a generator script in the durable scratch folder `C:/src/MonteCarlo-140-scratch` (outside every repo, not committed) that cuts the guide by the assignment rules, applies `rewordings.md`, inserts the new text, and writes UTF-8 without a BOM with CRLF; then checks with three scripts in the same folder, each first shown to fail on a planted fault: the start-up byte count (SC-001), the sentence comparison (SC-002) and the reference check (SC-003), plus the allowed-files and encoding checks (SC-004, FR-009). Specified in `plan.md` and `quickstart.md`.

**Rationale**: cutting a 138 KB file with 24 KB lines by hand edits is where text gets lost or doubled; a generator that fails when a heading or lead-in isn't found exactly once is reproducible, and can be rerun unchanged if `master` moves again before the commit. The comparison script then checks the result independently of how it was built.

**Alternatives considered**: hand edits with the Edit tool (error-prone at this size, and not repeatable after another merge); committing the scripts (the spec's Out of scope excludes a lasting check, and the scripts are only for this move).
