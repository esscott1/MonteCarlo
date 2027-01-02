---
name: uat
description: Run acceptance testing with the project's tester subagents. A word is required: `/uat game` plays "Play the game" (issue #190) with the game-uat agent; `/uat pages` has the tester agent run every automated test and then use the site's pages in a browser; `/uat all` does both, tests first. `/uat` alone only lists these options and asks which. Use whenever the owner says "/uat", "UAT the game", "play the game and report", "run all the tests and look for bugs", or "test the site".
---

# Acceptance testing: launch the tester subagents

This skill only launches subagents and relays their reports. It changes no code and files no issues.

| The owner types | Run |
|---|---|
| `/uat game` | the `game-uat` subagent |
| `/uat pages` (or `/uat tests`) | the `tester` subagent |
| `/uat all` | `tester` first, then `game-uat` |

Anything after the word is passed on as the owner's instructions (for example `/uat game only persona 02 and 06`, `/uat pages skip the slow set`).

## No word, or a word that isn't one of these

Launch nothing. Ask which one, with the question tool when it is available (otherwise in plain text), showing exactly these three options and nothing more:

- **game**: play "Play the game" with the personas and report bugs, feedback and parity gaps.
- **pages**: run every automated test, then use the site's pages in a browser looking for bugs.
- **all**: pages first, then game.

Then carry on with the owner's choice as if they had typed it.

## Before launching

1. **A browser tool must be in this session** (the Playwright MCP server's `mcp__playwright__*` tools). Without one, say so and stop: `claude mcp add playwright npx @playwright/mcp@latest`, then a new session. `tester` can still run the automated tests without it; offer that.
2. **The Plus code.** Both agents need it for the full pages. If the owner hasn't given it in this session, ask once. Pass it to the agent in its prompt; never write it to a file or repeat it in a reply.
3. **Which folder.** The agents test the code in this session's folder. Say which branch and commit that is (`git branch --show-current`, `git log -1 --format=%h`) before launching, so the owner can stop a run against the wrong worktree.

## Launching

Launch with the Agent tool, naming the subagent, and give it: the owner's instructions word for word, the Plus code, the trip budget for `game-uat` (30 unless the owner gave one), and today's date for the report's name. For `/uat all`, wait for `tester` to finish before starting `game-uat` (they would share port 5091 and the build's files).

## Afterwards

- Relay each agent's summary as it gave it, and name the report file under `docs/uat/`.
- List the suggested issues, each as bug or feature, and ask which to file. File only the ones the owner picks, with `/feature new`.
- Always say "issue #190" or "PR #123", never a bare number.
