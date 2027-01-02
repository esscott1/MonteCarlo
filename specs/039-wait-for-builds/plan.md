# Implementation Plan: One build or test run at a time on this machine

**Branch**: `feature/198-wait-for-builds` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

## Summary

A PowerShell script reads the process list and says whether another session is building or testing. `CLAUDE.md` tells
every session to run it first. No application code changes.

## Approach

- `tools/machine-busy/machine-busy.ps1`: `Win32_Process` for names, command lines and parents. This session is the
  nearest `claude.exe` above the script; a process with it among its parents is this session's own. Exit 0 free, 1 busy;
  `-WaitMinutes` does the minute-by-minute waiting so that no session writes its own loop.
- Matched: `testhost`/`vstest.console`, `dotnet build|test|publish|pack|msbuild|vstest`, the Playwright CLI's `test`
  (not `--ui`) and the Strategy Lab. Matching the verb leaves out build workers, the compiler server, language servers
  and `dotnet run` of the web app, which all stay alive while idle.
- `CLAUDE.md` (Commands, after the Windows gotcha), the constitution (Development workflow, version 2.3.0) and the
  `/feature` skill (gate 3's test step).

## Constitution Check

No financial math, page text or paid feature is touched. Principle III asks for tests with new behaviour: the script has
no automated test, since what it reads is this machine's live processes and CI runs on Linux.

## Not changed

`.claude/agents/tester.md` (issue #194) isn't on `master` yet; it gets the rule through `CLAUDE.md`.
