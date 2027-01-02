# Data model: The /uat skill, its two tester agents and the UAT personas

No application data changes. The feature's "data" is a set of files with rules between them.

## The skill

- **File**: `.claude/skills/uat/SKILL.md`; front matter `name: uat` and a `description`.
- **Words**: `game` → `game-uat`; `pages` and `tests` → `tester`; `all` → `tester`, then `game-uat`. No word, or another word: launch nothing, list the three options, ask.
- **Rule**: launches and relays only; changes no code and files no issues by itself.

## A tester agent

- **Files**: `.claude/agents/game-uat.md`, `.claude/agents/tester.md`; front matter `name`, `description`, `model`, `color`; no `tools` line (it inherits the session's).
- **Rules**: local site only (`http://localhost:5091`); writes only under `docs/uat/`; the Plus code comes from the owner in the session and is never written down.
- **Relationship**: `game-uat` reads `tests/uat/personas/` and `specs/036-play-the-game/`.

## A persona

- **File**: `tests/uat/personas/NN-<name>.json`, `NN` from `01` to `11`.
- **Shape**: a saved inputs file (`specs/035-later-life-care-event/contracts/inputs-file-v3.md`), version 3.
- **Validation**: `InputsFile.parse` returns `{ file }`; `file.page` is `optimizer` for `11`, `runner` for the rest.
- **Listed in**: the README's table, by its name without `.json`.

## A refused file

| File | `InputsFile.parse` returns |
|---|---|
| `x1-not-an-inputs-file.json` | `{ error: 'notInputs' }` |
| `x2-damaged.json` | `{ error: 'damaged' }` |
| `x3-newer-version.json` | `{ error: 'newer' }` |

## The persona README

- **File**: `tests/uat/personas/README.md`.
- **Rule**: its table's first column names every `.json` file in the folder, and only those.

## A report

- **File**: `docs/uat/<yyyy-mm-dd>-game-uat.md` or `-tester.md`, screenshots in `docs/uat/shots/`.
- **Rule**: local; never committed (`docs/` stays local).
