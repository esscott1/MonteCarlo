# Quickstart: checking the /uat tooling

Run from the feature's worktree unless a step says otherwise. Node commands run from Git Bash.

## 1. The files are there, and are the drafts

```bash
git ls-files .claude/skills/uat .claude/agents/game-uat.md .claude/agents/tester.md tests/uat | wc -l   # 18
```

Compare each with its draft in the main folder, ignoring line endings; every difference must be one named for the PR description:

```bash
for f in .claude/skills/uat/SKILL.md .claude/agents/game-uat.md .claude/agents/tester.md tests/uat/personas/*; do
  git diff --no-index --ignore-cr-at-eol --stat "/c/src/MonteCarlo/$f" "$f"
done
```

## 2. The persona check

```bash
node --test "tools/uat-personas/*.test.mjs"
```

Expected: every test passes, in well under 5 seconds. Then break something and see it named: change `x3-newer-version.json`'s version to 3, or cut `04-comfortable-couple.json` short, run again, and put it back (`git checkout -- tests/uat/personas`).

## 3. The other checks are undisturbed

```bash
node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"     # master's tests plus the persona check's
cd tests/browser && npx playwright test --list | tail -1           # the same total as on master
```

Then the whole set the constitution asks for before a PR: `dotnet test MonteCarlo.sln`, the Node tests above, and `npm test` in `tests/browser/`.

## 4. The skill, by hand (no agent is launched)

In a session started in this worktree:

- `/uat` → the three options and a question; nothing launched.
- `/uat game` without a browser tool → it says the browser tool is missing, gives the line that adds it, and stops.

A first real run of each agent is not part of this feature (spec, Clarifications).

## 5. The docs

Read only `CLAUDE.md`, then only the README: each should tell you how to start the three kinds of run, which agent does what, where the personas are and that reports go to `docs/uat/`, which stays local.

## 6. Nothing that shouldn't be committed

```bash
git diff --name-only origin/master...HEAD            # no docs/uat, no .mcp.json, no application code
```

The committed files hold no access code: the skill and agents only say to ask the owner for it.
