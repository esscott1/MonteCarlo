---
name: pr-description
description: Writes pull request descriptions. Use when creating a PR, writing a PR, or when the user asks to summarize changes for a pull request.
---

When writing a PR description:

1. Run `git diff master...HEAD` to see all changes on this branch. If the PR already has a description (`gh pr view <pr> --json body`), keep its `## Evidence` section and its `Closes #<n>` line.
2. Write a description following this format:

## What
One sentence explaining what this PR does.

## Why
Brief context on why this change is needed

## Changes
- Bullet points of specific changes made
- Group related changes together
- Mention any files deleted or renamed

## Evidence
The test pass counts, the measurements, and any step not run, as the feature's evidence task recorded them. Carry an existing Evidence section over unchanged unless newer figures replace it; leave it out only for a PR with no tests or measurements.

## Author
Name of the person who made the changes and include that this skill was used to generate the PR description.