# Contract: the persona check

`tools/uat-personas/uat-personas.test.mjs`, run by `node --test "tools/*/*.test.mjs"`.

## What it reads

- `MonteCarloSimulation.Web/wwwroot/inputs-file.js`, loaded in a `node:vm` context with `{ window: {} }`, for `InputsFile.parse`. It holds no copy of the format's rules.
- Every `.json` file in `tests/uat/personas/`, and that folder's `README.md`.

## What it requires

| Test | Passes when | A failure names |
|---|---|---|
| One per persona, `01` to `11` | `parse` returns `{ file }` with `file.page` `runner` (`optimizer` for `11`) | the file and the error returned |
| One per refused file | `x1` → `notInputs`, `x2` → `damaged`, `x3` → `newer` | the file, the reason expected and what was returned |
| The set | the folder's `.json` files are exactly eleven named `01-` to `11-` and three named `x1-` to `x3-` | what is missing or extra |
| The README | the names in its table's first column are exactly the folder's `.json` files, without `.json` | the names on one side only |

## What it does not do

- It doesn't check that a persona's plan does what the README says it is for (reach the wall, finish in every market): that depends on random markets, and is what the `game-uat` agent reports.
- It doesn't require version 3: a persona left at an older version still opens, by the format's own rule. The README tells whoever adds a file version to add the new input to the personas.
- It runs no browser and no server, and writes nothing.
