# Research: Reword the site as the Financial Freedom Planner

**Date**: 2026-12-29

## 1. Where the visitor's English lives

**Decision**: change the strings where they are defined: HTML `data-i18n` text for static text, `wwwroot/i18n/en.json` for script text, and the C# message with its `server.*` template for server messages.

**Rationale**: `i18n.js` takes the HTML as the English source and overlays `es.json` on it; scripts call `t()`; the client translates a server message by matching its English against the `server.*` templates (`I18n.translateServerMessage`). Changing one side without the other would show English in a Spanish page, or leave a server message untranslated.

**Alternatives considered**: renaming the i18n keys (rejected: the spec keeps key names, FR-016); changing text in `app.js` and `optimal.js` (not needed, since they only call `t()`; a grep found no hard-coded visitor text with the old wording).

## 2. Which C# messages and tests change

**Decision**: change exactly the server messages whose English matches a `server.*` template in `en.json`, and the tests that assert them:

| Message | Source | Template key |
|---|---|---|
| "Withdrawal must be non-negative." | `RunRequest.cs:88` | `server.withdrawalNonNegative` |
| "Survival must be a whole percent from …" | `OptimalRequest.cs:94-95` | `server.survivalWhole` |
| "The minimum survival must be below the maximum." | `OptimalRequest.cs:96` | `server.survivalOrder` |
| "Choosing the survival range is a Plus feature." | `FreeTier.cs:126-127` | `server.plusSurvival` |
| "Graduated withdrawals are a Plus feature." | `FreeTier.cs:84` | `server.plusGraduated` |
| "At most {max} withdrawal changes." | `WithdrawalChangeRequest.cs:28` | `server.withdrawalChangesMax` |
| "Each year can have only one withdrawal change." | `WithdrawalChangeRequest.cs:43` | `server.withdrawalChangeRepeated` |

Tests that assert these: `OptimalEndpointTests.cs:409-410, 426`, `TierAccessTests.cs:1075-1076`, `OptimalGraduatedTests.cs:79`, `GraduatedWithdrawalsTests.cs:110`, and the titles and headings in `PagesTests.cs:25-26, 81`. Each is updated to the new text, not removed.

**Rationale**: the template and the message must match exactly, or the page shows English in Spanish. The `RunRequest.cs` change is required even though the spec lists only the template, because the server's English is what the client matches.

## 3. Gordon's strings: a conflict with the done-when check

**Finding**: the spec puts every `gordon.*` key and `gordon-script.js` out of scope until #122, but several Gordon lines name "retirement" ("I'll set up your retirement plan", "how much would you like to spend each month in retirement"). Gordon's panel is on the Scenario runner, a public page. The spec's done-when and SC-001 say no public page shows "retirement" except two phrases and Model Info.

**Decision**: follow the explicit scope list (FR-016: `gordon.*` stays). SC-001's search excludes the `gordon.*` keys and the Gordon panel, and the review records the excluded lines. The owner decides whether Gordon's "retirement" lines are reworded now or with #122. Flagged in the final report.

**Alternatives considered**: reword Gordon's lines now (contradicts FR-016 and touches a conversation flow that #122 will replace); leave the check as written (it would fail).

## 4. Developer-facing text

- **Code comments** that say "the Optimal page" or "Graduated Withdrawals" are not visitor-facing and are not changed. They would be hundreds of edits with no effect on the site.
- **`SurvivalRange.cs:20`** throws an exception message for an internal constructor with bad input. It's developer-facing and not shown to visitors. Left as it is; it names the internal class, which keeps its name.
- **Identifiers** (`survivalMin`, `SurvivalRange`, `graduated-withdrawals`, `withdrawalChanges`, CSS `survival-range`) keep their names (FR-016).
- **Model Info** (`info.*`, `lab.*`, `strategy-lab.json`) keeps its wording, including "What changed on the Optimal page" and "retirement" in its prose, as the spec says.

## 5. Spanish

**Decision**: use the five approved terms exactly as the owner gave them (Planificador de Libertad Financiera, Optimizador de gasto, Gasto mensual, Confianza, Etapas de la vida). Every other Spanish sentence follows the existing `es.json` register: "retiro" for withdrawal becomes "gasto" where it means spending; "supervivencia" becomes "confianza" where it names the share of markets; "retiros graduales" and "cambios en el retiro" become "etapas de la vida". Retirements that name an account's withdrawal (`runner.money.totalWithdrawals`, `runner.table.withdrawal`) keep "retiro".

**Rationale**: the owner said the terms are good and that the Translations page is where they can be corrected later. Each Spanish sentence is a draft in the same change; the review sheet makes it visible.

## 6. Layout baselines

**Decision**: run the browser suite first. Baselines are name-keyed (`label:survivalMin`), so they move only where a changed label changes an input's, label's or tab's box. Rewrite with `npm run test:update` only if a test fails on a box change, and review every changed box before committing.

**Rationale**: FR-021 and the project's layout test rules. "Minimum confidence" and "Life Phases" are close in length to the old labels, so most boxes won't move, but the tab text may.

## 7. Documentation

- `README.md`: title (line 1) and the purpose paragraph (line 5). Other mentions (the Optimal page section, the survival range) are reworded to match the visible names.
- `.github/ISSUE_TEMPLATE/config.yml` line 3 and `feature-request.yml` line 2 name the product.
- `CLAUDE.md`: product and page names and visible labels. The guidance's internal terms stay.
- `docs/i18n-review.csv` is regenerated, and it's the one `docs/` file committed (CLAUDE.md).

## 8. Open points for the owner

1. Gordon's "retirement" lines (section 3): reword now, or with #122.
2. Spanish sentences beyond the five terms are drafts (section 5).
