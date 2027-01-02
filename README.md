# Financial Freedom Planner

## Primary Purpose

This application is, at its core, a planner for a person's whole financial life: it lets people explore how much they can spend each month and how long their money is likely to last, by simulating how a portfolio might hold up against years of spending.
It answers how much money is available to spend each month: the plan starts on the **Balances as of** date, with
the balances you have that day, even while a job still pays. Both pages fill in the first day of the current month (January
1, 2027 at the earliest); you can change it, and a shared link or a plan sent from the Optimizer keeps its own date.
It runs through the age you choose: **Plan through age**, 95 unless you change it. The plan ends on the anniversary of its
start that falls while you are that age, and the line under the field gives that date and the number of years.

Federal tax follows the household's **filing status**, chosen on both pages' Demographics tab (every tier): Single or
Married filing jointly. Married uses the 2026 joint brackets, long-term gains brackets and Medicare IRMAA tiers
([FederalTaxBrackets.cs](MonteCarloSimulation.Core/FederalTaxBrackets.cs)) and a $32,000 standard deduction default. It
models two people the same age with one combined Social Security benefit, both paying Medicare's surcharge.

Tax Deferred money is subject to **required minimum distributions** from 73 (born 1951–1959) or 75 (born 1960 or
later), sized by the IRS Uniform Lifetime Table
([RequiredMinimumDistributions.cs](MonteCarloSimulation.Core/RequiredMinimumDistributions.cs)). Each year's RMD comes out
first and is taxed as ordinary income; what spending doesn't need is saved to Brokerage after tax. The Scenario runner's
year tables mark an RMD year's Tax Deferred withdrawal with an **RMD** footnote explaining the amount.

**Money arriving** later (Plus) is up to three rows on both pages' Other Income tab, each an amount, how many years
after the plan starts it arrives (by the end of that year, before the plan ends) and its kind: **After-tax** money (an
inheritance, a home sale) goes into Brokerage as basis, so it's never taxed itself, and **Tax Deferred** money (a
rollover such as a pension or a spouse's 401(k)) goes into Tax Deferred, to be drawn, taxed and counted for RMDs like
the rest of it ([MoneyArrival.cs](MonteCarloSimulation.Core/MoneyArrival.cs)). The first row starts at $1,000,000
after-tax in year 10.

**Employment** (every tier) is a tab on both pages, between Other Income and Annuity: one W-2 job's gross monthly pay,
its start date (the day your plan starts unless you change it) and its **last day of work**. Pay rises with
inflation, comes monthly and is taxed: federal income tax as the bottom of the year's income, plus the employee's Social
Security and Medicare (payroll) tax ([PayrollTax.cs](MonteCarloSimulation.Core/PayrollTax.cs)). What's left after the
month's spending is saved to Brokerage, to spend in later years. Each working year also puts the most it may into a Roth
IRA (the yearly limit, with the catch-up at 50 and a second IRA for a married couple, reduced at higher incomes and never
more than the pay), from pay beyond spending first and then from Brokerage only while the sale's gains are taxed at
0% ([RothContributionYear.cs](MonteCarloSimulation.Core/RothContributionYear.cs)). Working fills the lower tax brackets, so Roth
conversions shrink or stop until the job ends. While a job pays, the Optimizer weighs only Social Security starts on or
after the last day of work, or at 67 or later, because Social Security's earnings test isn't modeled. State tax, raises and
401(k) contributions aren't modeled either.

The Scenario runner's **Annuity** tab (Plus) adds up to three income annuities the household **plans to buy** (Annuity
1, 2 and 3). Every annuity is bought on its **purchase date** (from the day your plan starts until it ends) with money
entered on Your Money: **Paid with** is **Tax Deferred** money, or **After-tax** money, which comes from Brokerage first,
then Roth (only Roth contributions before 59½). Money arriving lands in Brokerage or Tax Deferred, so pick that kind of
money and a date after it arrives. Each pays a monthly amount (default $2,600) from its purchase date (a **SPIA**) or
from a start date up to two years after it (a **DIA**), for the rest of the horizon. The amount is fixed in dollars unless
a **COLA** (Plus) raises it 2% each January; a COLA annuity's first year pays 10% less than a level one, so ticking COLA
lowers the monthly amount by 10% (and unticking puts it back). Each annuity has its own amount, price, type, dates, money
and COLA. One bought with Tax Deferred money can't have the COLA if it starts paying before you're 59½ (six months after
your 59th birthday): before then, payments from a tax-deferred account avoid the 10% penalty only if they stay equal. Each
simulated market pays the price from the balances on the purchase date; a Brokerage sale pays tax on the gains it sells.
When the money falls short of the price in some market, that run buys what it can, and the payment shrinks to match; the
results say how many runs bought each in full. Like Social Security, the payments are income that reduces what the
portfolio must supply, and any excess is saved to Brokerage. For taxes, an annuity bought with Tax Deferred money stays in
a tax-deferred account and every payment is ordinary income. One bought with after-tax money has the exclusion ratio: its
price (default $400,000) comes back tax-free, 1/312 of it in each of the first 312 payments (26 years), and after that
every payment is ordinary income ([Annuity.cs](MonteCarloSimulation.Core/Annuity.cs)).

The **Optimizer** looks for the most you can spend each month that still lasts in 80–85% of simulated markets. Its
**Confidence range** (Plus), beside Simulated markets, lets you aim elsewhere: enter a minimum and a maximum, whole percents
from 50 to 99 (say 90 and 95), and it recommends the spend that lasts in the middle of the range (92.5%), with the
spends at its two ends, and chooses the Social Security start, withdrawal order, conversion line and any annuity for
that target. The page, and the note when you run the result in the Scenario runner, name the range you chose. Free
visitors see it locked at 80–85, and the server refuses another range from them
([SurvivalRange.cs](MonteCarloSimulation.Optimizer/SurvivalRange.cs)). **Let the Optimizer choose the mix** (Plus, on the
Asset Classes tab) also tries other splits of stocks, bonds and cash, keeping your returns, std. devs and correlation, and
recommends one only when it allows more spending than yours; the card shows both, and how the plan fares on markets the
search never saw ([MixSearch.cs](MonteCarloSimulation.Optimizer/MixSearch.cs)).

Free visitors' Optimizer results say "Consider buying an annuity", with about how much it could add a month when that's $100 or more. The Optimizer (Plus, unless "Consider buying an annuity" is unticked on its Annuity tab) weighs **buying** an annuity: a SPIA bought on the day the plan starts, in $100,000 steps up to what the money can pay, at today's rate (below), each size both level and with the 2% COLA (starting 10% lower; with Tax Deferred money, the COLA only from 59½), and paid for either with Tax Deferred money (a qualified annuity: every payment is ordinary income) or with after-tax money, Brokerage first and then Roth (a non-qualified annuity: its price comes back tax-free over 26 years). Like one you enter, it's a planned purchase: each simulated market pays for it from the balances on that date, so the balances you entered stay as they are. It recommends the purchase that raises the 82.5% spend most, if any, and shows the spend and the typical money left at the end with and without it; It also weighs buying a SPIA after each **money arriving** row (an inheritance, a rollover) arrives, on the January 1 after, with the kind of money that arrived (after-tax money, or Tax Deferred money for a rollover), in $100,000 steps up to the row's amount: priced at today's rate for the age then (the page says the real rate may be higher or lower), qualified with Tax Deferred money and non-qualified with after-tax money (whose Brokerage sale pays tax on its gains, so some markets buy a little less than all of it), and kept only when it raises the 82.5% spend. A plan holds at most three annuities in all. **Run in Scenario runner** carries the purchases across as planned purchases on the Annuity tab, each with its money and date, and the balances as entered. The simulation assumes the household lives the whole horizon, so large purchases often win; the money-left figures show what they cost heirs.

The tab sets each annuity's monthly payment from its price: the best current payout per $100,000 for the age on its
purchase date, with its as-of date. It follows every change to the price, dates, age and COLA; to enter an insurer's
offer instead, check **I have my own quote**. The rates come from the [LifeAnnuities.us SPIA Payout Index](https://lifeannuities.us/rates/spia-payout-index/)
(CC BY 4.0). The index has only a few ages (men 65, 70 and 75, women 65), so other ages from 55 to 80 are estimated with
a standard annuity-pricing formula fitted to them ([SpiaPayoutModel.cs](MonteCarloSimulation.Web/SpiaPayoutModel.cs)):
within about 3.5% of the site's published table at every age. The same formula estimates purchases outside those ages
and DIAs (up to two years' wait), which have no published rates to check against and are labeled as estimates. Plus gets a man's rate; choosing the gender is Pro. The
app fetches the index at most once a week, on the first rate request after Monday 6:00 AM Mountain time, and keeps the
last figures if that fails ([SpiaPayoutIndex.cs](MonteCarloSimulation.Web/SpiaPayoutIndex.cs)).

**Optimize**, beside Run, runs the Optimizer on the Scenario runner's own inputs with 167 simulated markets: it fills in
the monthly spend that survives about 82.5% of them, the best Social Security start age and amount, and any annuity it
decides to buy (added beside any the scenario already has, up to three in all), then runs it. Free visitors get the Optimizer's $500 range and
the low end of it. **Optimize Social Security** (Plus), on the Other Income tab, keeps the spend and everything else and
looks only for the Social Security start (each birthday from 62 to 70, from the 62/67/70 estimates in its flyout) that
lets the most of 167 simulated markets survive, then puts it in and runs.

The reverse question, **"I want to spend this much a month; how much longer do I have to work?"** (Plus), is answered by the
server (`POST /api/run/stop-work`), on no page yet: the fewest whole years of further work at which the spend lasts in
enough simulated markets, never disagreeing with Optimize, and what one more year would add. It leaves out 401(k)
contributions, state tax and health costs before Medicare
([StopWorkSolver.cs](MonteCarloSimulation.Optimizer/StopWorkSolver.cs)).

**Save inputs** and **Upload inputs**, above the inputs on both pages and on every tier, keep a plan as a file: Save
downloads the inputs as entered, with no run needed, and Upload puts them back without running anything, with an Undo. The
file is made and read in the browser and never sent to the server; it's readable JSON holding the birthdate and balances,
not encrypted ([the format](specs/029-save-load-inputs/contracts/inputs-file.md)). Either page opens the other's file:
the inputs both have carry over, and a note names the rest. A Free visitor opening a file with paid inputs keeps the Free
values, and is told which were left.

After a run, **Share scenario** (beside Run, and in the results summary) copies a link to the Scenario runner holding
that run's inputs: only the numbers and dates, packed into the link itself, so nothing is stored and no names are
involved ([scenario-link.js](MonteCarloSimulation.Web/wwwroot/scenario-link.js)). Opening the link fills the inputs and
runs them. On every tier: when the scenario uses paid inputs the visitor's tier doesn't have, the link goes first to
the access-code page, which comes back to the scenario once a code is entered, or offers to continue without one, with
those inputs set back to their Free values.

## Secondary purpose: illustrating Claude AI and CI/CD concepts

Beyond the simulation itself, this repo doubles as a small, direct illustration of several Claude AI and CI/CD concepts, each implemented as simply as possible rather than abstracted into a reusable framework:

- **An end-to-end, human-in-the-loop change pipeline** — click the pencil icon on the Scenario runner page to submit a change request directly (currently scoped to changing the page's header and title). That request is composed into a Jira story by AI (see the tool-use bullet below), labelled with its type and moved straight to In Progress, which dispatches it to the headless CI/CD agent described below. The agent implements the change on a feature branch and the workflow opens a pull request for a human to review and merge — AI drives the request and the implementation, and the one human approval is merging the PR; Jira is the record of each request. The full sequence is in [How a change request becomes a pull request](#how-a-change-request-becomes-a-pull-request) below.
- **MCP (Model Context Protocol) via a Skill** — [.claude/skills/jira-commit/SKILL.md](.claude/skills/jira-commit/SKILL.md) defines a workflow that uses the Atlassian MCP server to comment on and transition Jira issues as part of committing and pushing a code change, linking the commit and the Jira issue back to each other in both directions.
- **Subagents for acceptance testing, launched by a Skill** — [.claude/skills/uat/SKILL.md](.claude/skills/uat/SKILL.md) defines `/uat`, which launches one of two subagents and relays its report: `/uat game` runs [game-uat](.claude/agents/game-uat.md), which plays "Play the game" in a real browser with the made-up households in [tests/uat/personas/](tests/uat/personas/README.md), and `/uat pages` runs [tester](.claude/agents/tester.md), which runs every automated test and then uses the site's pages like a visitor (`/uat all` does both, tests first). Neither changes code or files issues, and their reports stay on the machine that ran them (`docs/uat/`). A test keeps every persona opening with the app's own reader of saved inputs files.
- **Headless agents in CI/CD, routed by Jira label** — [.github/workflows/agent-dispatcher.yml](.github/workflows/agent-dispatcher.yml) receives a `repository_dispatch` event carrying a Jira story's key, summary, description and labels, and routes on the story's exact `agent-` label to a handler workflow for that type of change, such as [agent-title-change.yml](.github/workflows/agent-title-change.yml), which runs Claude Code non-interactively (`claude -p`). Shared steps around every handler create the feature branch, prove the handler stayed on it and in its scope, push it, open the pull request, and report back to Jira. See [Story types](#story-types).
- **Tool use in an application, not just tooling** — [MonteCarloSimulation.Web/ChangeRequestAgent.cs](MonteCarloSimulation.Web/ChangeRequestAgent.cs) calls the Anthropic API with a single forced tool call to compose a Jira story's fields from a visitor's change-request submission, and [MonteCarloSimulation.Web/JiraClient.cs](MonteCarloSimulation.Web/JiraClient.cs) is the only thing that actually writes to Jira (the model itself never reaches Jira directly). `Program.cs` wires the two together behind the `/api/change-request` endpoint, with the flow exposed to visitors through a flyout form in the web UI.

### How a change request becomes a pull request

The one human approval is **merging the pull request**. Jira only records each request: the app moves stories along by itself.

1. **A visitor submits the request.** On the Scenario runner page, the pencil icon opens a form for a summary, a description and the change-request passphrase. It posts to `POST /api/change-request`, which allows 5 requests per address over a rolling hour (`RequestQuota`) and checks the passphrase before doing anything else. After a refusal the form says exactly when the next request is allowed, and it shows how many are left after each one. *Uses:* `ChangeRequest__Passphrase` (Azure).
2. **AI composes the Jira story; the app files it.** [ChangeRequestAgent.cs](MonteCarloSimulation.Web/ChangeRequestAgent.cs) calls the Anthropic API with one forced tool call to compose the story's summary and description. The server verifies the result, and [JiraClient.cs](MonteCarloSimulation.Web/JiraClient.cs) creates the story in the `SCRUM` project with the label **`agent-title-change`** ([StoryLabels.cs](MonteCarloSimulation.Web/StoryLabels.cs)). The visitor sees the new issue key. *Uses:* `Anthropic__ApiKey`, `Jira__Email` and `Jira__ApiToken` (Azure).
3. **The app moves the story to In Progress** straight away (`JiraClient.TransitionAsync`). There's no triage step in Jira. If the move fails, the story and its key still exist, and moving it by hand starts the agent.
4. **A Jira Automation rule dispatches it.** The rule "Trigger AI Agent on In Progress" fires when a work item with a label beginning `agent-` moves to In Progress. It sends a web request to GitHub's repository dispatch endpoint, `POST https://api.github.com/repos/esscott1/MonteCarlo/dispatches`, with this payload:

   ```json
   {
     "event_type": "run_claude_agent",
     "client_payload": {
       "issue_key": "{{issue.key}}",
       "summary": "{{issue.summary.jsonEncode}}",
       "description": "{{issue.description.jsonEncode}}",
       "labels": {{issue.labels.asJsonStringArray}}
     }
   }
   ```

   `labels` is left unquoted: it renders a JSON array of the story's labels. If Jira rejects that function, `"labels": "{{issue.labels.join(\",\")}}"` (a comma-separated string) works too. The rule lives in Jira, not in this repo. *Uses:* a GitHub token stored in the rule's web-request settings.
5. **The dispatcher routes on the exact label.** [agent-dispatcher.yml](.github/workflows/agent-dispatcher.yml) checks the issue key is `SCRUM-<number>` and finds the story's `agent-` label ([resolve-story-type.mjs](.github/scripts/resolve-story-type.mjs)). The label must exactly match a handler in the [Story types](#story-types) table; a label ONLY starting with `agent-` isn't enough. A story with none, or with one that has no handler, ends here as a no-op (the run's summary says why); two `agent-` labels are refused as ambiguous.
6. **The handler makes the change on a feature branch.** For `agent-title-change`, [agent-title-change.yml](.github/workflows/agent-title-change.yml):
   - creates a branch `feature/<issue key>-agent-<yyyyMMdd-HHmm>` from `master` ([agent-prepare](.github/actions/agent-prepare/action.yml));
   - runs Claude Code non-interactively (`claude -p`, model `claude-sonnet-5`) with the handler's instructions ([title-change.md](.github/agent-prompts/title-change.md)) and the request. The request reaches the agent as data in its prompt, never as shell; the agent may only edit files, run `dotnet build`/`dotnet test`, and use git's `add`, `status`, `diff` and `commit`. It's told to work only on its branch, never to commit to `master`, and never to push or open pull requests.

   The agent changes the page's `<h1>` and `<title>`, builds, tests, and commits as `<issue key> Implement <summary>`. *Uses:* `ANTHROPIC_API_KEY` (GitHub secret).

   For `agent-translation-update` (Spanish corrections from the [Translations page](#reviewing-and-correcting-the-spanish)), [agent-translation-update.yml](.github/workflows/agent-translation-update.yml) uses no AI: on a branch `translations/<issue key>-es`, [apply-translation-update.mjs](.github/scripts/apply-translation-update.mjs) decodes the edits the app encoded in the story (a `translation-update:v1:` block), checks every one again against `es.json`, changes only those keys' lines, regenerates the review sheet, and the workflow commits.
7. **The workflow checks the work and opens the pull request** ([agent-finish](.github/actions/agent-finish/action.yml)). [check-handler-work.sh](.github/scripts/check-handler-work.sh) refuses to push unless the handler is still on its feature branch, the local `master` didn't move, everything is committed, and every changed file is in the handler's scope (for title changes, `MonteCarloSimulation.Web/wwwroot/*.html`), with nothing under `.github/`. The branch is pushed by an explicit refspec, so the push can only ever create that branch, and the PR is opened against `master`, titled `<issue key> <summary>`. The workflow then comments the PR link on the Jira story and moves the story to **In Review** ([jira-report.sh](.github/scripts/jira-report.sh)); if the run fails, it comments the run's link instead. [ci.yml](.github/workflows/ci.yml) runs the tests on the PR: the workflow starts it on the branch itself, because a PR opened with the built-in `GITHUB_TOKEN` doesn't run other workflows without a manual approval, and the run reports its result on the PR as the **CI / test (started by the agent workflow)** status. *Uses:* `GITHUB_TOKEN` (automatic), and `JIRA_EMAIL` and `JIRA_API_TOKEN` (GitHub secrets).
8. **A person reviews and merges** — the only approval. Merging to `master` runs the deploy workflow below, which runs the pull request's tests again on the merged code and then publishes the site. *Uses:* `AZURE_WEBAPP_PUBLISH_PROFILE` (GitHub secret).

### Story types

| Label | Handler | Kind | May change | Branch |
|---|---|---|---|---|
| `agent-title-change` | [agent-title-change.yml](.github/workflows/agent-title-change.yml) | Claude Code, with [title-change.md](.github/agent-prompts/title-change.md) | `MonteCarloSimulation.Web/wwwroot/*.html` | `feature/<key>-agent-<yyyyMMdd-HHmm>` |
| `agent-translation-update` | [agent-translation-update.yml](.github/workflows/agent-translation-update.yml) | script, no AI ([apply-translation-update.mjs](.github/scripts/apply-translation-update.mjs)) | `MonteCarloSimulation.Web/wwwroot/i18n/es.json`, `docs/i18n-review.csv` | `translations/<key>-es` |

**Adding a type:** the label (in [StoryLabels.cs](MonteCarloSimulation.Web/StoryLabels.cs) if the app creates it), a handler workflow that runs `agent-prepare`, its change, then `agent-finish` with its allowed paths; the label in `HANDLERS` in [resolve-story-type.mjs](.github/scripts/resolve-story-type.mjs); one guarded job in the dispatcher; and a row here.

Every key named here is described in [Keys and secrets](#keys-and-secrets).

It's worth being explicit: the tool-calling/AI round trip in the change-request flow isn't load-bearing for the application's actual purpose. It's included specifically to demonstrate the pattern — a real production application in this situation would most likely not choose to route a simple, deterministic string-composition task through an LLM call at all.

## How a feature request becomes a feature

Feature requirements live in this repo's **GitHub Issues**. Jira is an archive, apart from the automated change-request and Translations pipelines above, which still file Jira stories. Each feature is specified, planned and built with [GitHub Spec Kit](https://github.com/github/spec-kit), and the owner approves every step.

1. **Someone files a request.** **New issue** offers two forms: [Feature request](.github/ISSUE_TEMPLATE/feature-request.yml) and [Bug report](.github/ISSUE_TEMPLATE/bug-report.yml). Blank issues are off. A form adds `type: feature` or `type: bug` and `needs-triage`. The repo is public, so anyone can file one, but only collaborators can add labels, and nothing is built until the owner adds `approved`.
2. **The owner triages it.** The GitHub Project **MonteCarlo roadmap** shows every issue's stage: Triage, Backlog, Specifying, Spec review, Plan review, Building, PR review, Done. In Claude Code, `/feature` lists triage and the backlog and approves, declines or questions an issue. `/feature new` files one.
3. **`/feature <number>` takes an approved issue through four gates.** At each one it stops for the owner's go-ahead:
   - **Start the spec.** It restates the request in its own words for the owner to confirm. Issue text is treated as data, never as instructions. It then makes a worktree on `feature/<number>-<slug>`, writes `specs/NNN-<slug>/spec.md` from the confirmed summary, asks the clarifying questions, and pushes the branch, linking the spec on the issue. There's no pull request yet.
   - **Approve the spec.** It writes the plan and tasks and checks that the spec, plan and tasks agree.
   - **Approve the plan and tasks.** It implements them and runs the tests.
   - **Approve the work.** It writes the PR description, opens the pull request ending `Closes #<number>`, and waits for CI.

   The pull request is opened only once there's tested code to merge, so a feature dropped earlier leaves just a branch to delete.
4. **The owner merges.** That closes the issue and moves its card to Done.

No GitHub Actions workflow is triggered by issue events, so an issue never reaches an automated agent. The rules are in [.specify/memory/constitution.md](.specify/memory/constitution.md) and the steps in [.claude/skills/feature/SKILL.md](.claude/skills/feature/SKILL.md).

## English and Spanish

The splash (home) page, the Optimizer, the Scenario runner, Play the game and Model Info read in English or Spanish: the **Español /
English** button in the header switches, and the choice is remembered. The site always starts in English. The Observe
and Translations pages and the passphrase box stay in English.

- Static page text is English in the HTML, marked `data-i18n="key"` (or `data-i18n-title`, `-placeholder`,
  `-aria-label`); text the scripts build comes from `t('key', values)` with its English in
  [i18n/en.json](MonteCarloSimulation.Web/wwwroot/i18n/en.json). [i18n/es.json](MonteCarloSimulation.Web/wwwroot/i18n/es.json)
  has the Spanish for every key. [i18n.js](MonteCarloSimulation.Web/wwwroot/i18n.js) applies it.
- Server messages (validation errors, the passphrase and rate-limit messages) come back in English and are re-worded in
  the browser by matching their English templates (the `server.*` keys). Numbers and money keep the US format.
- Model Info's figures and labels come from the Strategy Lab's published data, in English. Its labels and strategy
  definitions have Spanish under `lab.label.*` and `lab.def.*` keys, shown only while `en.json`'s English still matches
  the data; household descriptions are translated by template (`lab.household.*`). After republishing the lab with new
  wording, the i18n test names each key to update.
- `tools/i18n/i18n.test.mjs` (run by CI) fails if a key is missing or unused, a translation drops a `{placeholder}`, a
  server message has no template, Model Info's lab text has no current translation, or the review sheet is out of date.

### Reviewing and correcting the Spanish

- **The Translations page** ([translations.html](MonteCarloSimulation.Web/wwwroot/translations.html), in the landing
  page's menu) is where a reviewer corrects the Spanish. It's behind the change-request passphrase (unlocking uses the
  Observe access check, with the same 5-per-hour limit) and stays in English. It lists all of the site's text: key,
  where it appears, English, and the Spanish, which is editable. It has search (accents ignored), a part-of-the-site filter
  and "Changed only".
  - Edits are kept as a draft in the reviewer's browser and checked as they type. They must keep the same `{placeholders}`
    and use only `<strong>` and `<em>` (or a tag the current text already has).
  - **Preview** opens a translated page in Spanish with the unsaved edits applied (`i18n.js` overlays them on `es.json`)
    and a banner to stop the preview.
  - **Submit** posts to `POST /api/translations/proposal` (5 per address per rolling hour). The server checks the
    passphrase and every edit against the live `es.json` ([TranslationProposal.cs](MonteCarloSimulation.Web/TranslationProposal.cs)),
    creates a Jira story labelled **`agent-translation-update`** with a readable list of the changes and the encoded
    edits, and moves it to In Progress. From there it follows the [pipeline above](#how-a-change-request-becomes-a-pull-request):
    the PR applies exactly the submitted text, and merging it puts the corrections live. *Uses:* `ChangeRequest__Passphrase`,
    `Jira__Email` and `Jira__ApiToken` (Azure); no AI.
- [docs/i18n-review.csv](docs/i18n-review.csv) has the same list as a spreadsheet (key, where, English, Spanish, and a
  column for corrections) for Excel or Google Sheets; [docs/i18n-glossary.md](docs/i18n-glossary.md) lists the terms.
  After changing `es.json` by hand, regenerate the sheet with `node tools/i18n/review-sheet.mjs`.

## Free, Plus and Pro

The app has tiers: **Free**, **Plus** ($3.99 a month) and **Pro** ($100 a month: everything in Plus, plus choosing the
annuitant's gender for annuity rates, and features still to be built). Until sign-in and payments are added, each paid tier is unlocked with a secret **access code**
instead.

- **The site's mode.** Two switches on the Observe page's **Features** section (behind the change-request passphrase)
  say what the site offers, for every visitor at once:

  | Plus | Pro | Mode | What a visitor sees |
  |---|---|---|---|
  | off | off | **Free Only** | The Free version: paid features greyed, with no badges and no way to upgrade. |
  | on | off | **Plus Available** (the default) | Paid features locked with blue Plus badges; a Plus code unlocks them. |
  | off | on | **Pro Available** | The same features locked with deep purple Pro badges and locks; a Pro code unlocks them. |
  | on | on | **Plus and Pro Available** | Each badge names the cheapest tier with that feature; either code works. |

  A flip applies to each visitor's next request, and open pages follow when their tab is next focused. Switching a
  tier off drops everyone who unlocked it back to Free. The switches are kept in a small file
  ([SiteFlags.cs](MonteCarloSimulation.Web/SiteFlags.cs)): `/home/data/montecarlo/site-flags.json` on App Service
  (kept across restarts and deploys) and `MonteCarloSimulation.Web/App_Data/site-flags.json` locally (gitignored).
  Until a switch is flipped, its default comes from `FeatureManagement` in
  [appsettings.json](MonteCarloSimulation.Web/appsettings.json): `TierPlus` on, `TierPro` off.

- **What each tier gets** is a list of feature ids under `Tiers` in appsettings.json
  ([Features.cs](MonteCarloSimulation.Web/Features.cs)); the code asks whether a visitor may use a feature, never which
  tier they're on ([FeatureAccess.cs](MonteCarloSimulation.Web/FeatureAccess.cs), `GET /api/me`). A Free visitor's
  locked inputs stay at the pages' defaults: Roth conversions off, no money arriving (one row, locked at $0), no annuities, no spending events (the Life Phases tab, whose named phases everyone sees), the standard deduction at
  `FreeDefaults:StandardDeduction` (`FreeDefaults:StandardDeductionMarried` when married), and the default returns, std. devs and correlation. The pages lock them, and
  `/api/run` and `/api/optimal` refuse anything else with a 403 naming each field
  ([FreeTier.cs](MonteCarloSimulation.Web/FreeTier.cs)). The annuity's COLA is Plus too.
- **The Free Scenario runner.** A Free visitor enters one **total** for Roth and one for Brokerage instead of basis and
  gains. Each total is split by the `FreeDefaults` shares (Brokerage 50% gains / 50% basis, Roth 100% basis), on the
  page and again on the server, whatever split the request carries. Unlocking Plus shows the basis and gain fields
  holding that split. A Free run's year tables show the Plus tax detail (brackets, room to the next bracket, Medicare
  IRMAA, Roth conversions and who paid) for each run's first 3 years only, as a preview in lighter grey with the Plus
  badge, and each year's tax totals after that ([FreeRunView.cs](MonteCarloSimulation.Web/FreeRunView.cs);
  `FreeDefaults:TaxDetailTeaserYears`).
- **The Game tab** (Scenario runner, beside the chart's Graph tab) plays one simulated market of the last results as a
  road trip, a year at a time: the car is the plan, each mile marker a year with what was spent, the speedometer the
  monthly spending against the plan, the charge gauge the balance as a share of the start, and signs for the year's
  stock, bond and cash returns (a negative one in red), each life phase and each event. Each marker gives the age
  reached that year, the gauge names what recharges it with each payment's dollars, and a bar under the road moves the
  trip to any year. A market that falls short drives on, over a rough road with smoke in each year that spends less
  than its plan, to the end of the plan, or into a brick wall once nothing is left and nothing more comes in. The trip
  opens at half speed (0.5×, 1×, 2×, 4×).
  Plus and Pro (the `game` feature) choose among the worst case, the 10th, 50th and 90th percentiles and the best
  case, ranked as the results summary ranks them. A Free visitor sees the first 3 years of the 50th percentile, without
  the returns or event signs, and each year's three returns are sent only to visitors with the feature.
- **Play the game** (the splash page's third tile, [play.html](MonteCarloSimulation.Web/wwwroot/play.html)) is the same
  trip seen through the windshield. Park outside the bank and either upload the inputs saved on the Scenario runner or
  the Spending Optimizer, or go inside, where Thomas the advisor asks for the plan a question at a time: the essentials
  first, then each default to keep or change (he's scripted, part of the game, and no advisor). Then drive:
  each year's mile marker and returns sign come up the road, a life phase or event hangs on a sign over it, the
  rear-view mirror shows the year just passed, and the dashboard has the charge gauge (with an arrow for a balance
  that rose or fell) and two speedometers, the month's spend in today's dollars and in future dollars. On the way, Plus and Pro can decide: spend $100 a month less
  or more, take the off-ramp (stop working) or the on-ramp (go back), take the Social Security turn, or pull into the
  annuity station and buy one at today's rate. A decision made in a year changes the plan from the next January 1,
  and the same market is driven on with it, so the years already passed read the same; the trip's end lists the
  decisions beside how that market ends with the plan as it was set up. At the end the plan as driven can be saved or
  opened in the Scenario runner. A Free visitor gets the Game tab's preview: the first 3 years of the 50th
  percentile, without decisions. The file is read in the browser and kept for the tab's session only. **Start a new
  plan**, in view at every step, forgets the plan, Thomas's answers and the decisions after asking. The Scenario runner
  and the Spending Optimizer each have a **Play the game** button that opens the game in a new tab with the inputs on
  that page: from the Optimizer the whole recommended plan, or, when there's none for those inputs, with Thomas asking
  for the Social Security start and the monthly spend.
- **The Free Optimizer** runs 167 simulated markets and takes one Social Security amount, the benefit at 67; the
  amounts at 62 and 70 follow SSA's rules (70% and 124% of it). Its answer is a teaser: the recommended monthly spend
  as a $500 range ("about $6,000–$6,500 a month"), without the exact amount, the best claiming age, the comparison of
  every age or the hand-off to the Scenario runner.
- **Badges.** [paywall.js](MonteCarloSimulation.Web/wwwroot/paywall.js) puts a small pill beside each locked feature:
  "✦ Plus" in blue, or "◆ Pro" in deep purple when Pro is the cheapest tier on offer with it (Pro's locked inputs get a
  purple edge too). Hovering, focusing or tapping it shows the price and an **Enter access code** link that opens in a
  new tab (`/billing/subscribe?tier=`, which goes to the access-code page now and will go to checkout later). Entering a
  code there unlocks the original tab in place, without losing anything typed. Once a visitor's tier has a feature, the
  same spot shows "✓ Plus" or "✓ Pro" (its flyout just says "Enabled") and the inputs are outlined in that tier's
  colour. A Plus visitor also sees "◆ Upgrade to Pro" in the header while Pro is on offer: Pro's price, what it will add
  (`Tiers:Pro:Highlights`), and the link to enter its code.
- **Access codes.** [access.html](MonteCarloSimulation.Web/wwwroot/access.html) lists the tiers on offer and sends the
  code to `POST /api/tier-access`, which sets a browser-session cookie holding a token signed with that tier's code and
  good for 12 hours at most ([TierAccessToken.cs](MonteCarloSimulation.Web/TierAccessToken.cs)), so changing a code
  signs out everyone who used the old one. Attempts are limited to 20 an hour per address. "Use the Free version" clears
  the cookie.
- **Running it locally:** `dotnet run --project MonteCarloSimulation.Web` starts as Plus Available. Put the codes and
  the change-request passphrase in user secrets (see [Keys and secrets](#keys-and-secrets)); enter a code to unlock a
  tier, and open Observe from the home page's menu to switch modes. Local switches are kept in `App_Data`, separately
  from the live site's.

## Deployment

The tests that guard the site are defined once, in [.github/workflows/tests.yml](.github/workflows/tests.yml), as four groups that run at the same time: the engine (Core, Strategy Lab and Optimizer), the web app, the Node scripts and the browser tests.

Every pull request runs them through [.github/workflows/ci.yml](.github/workflows/ci.yml), whose final `test` job passes only when all four groups pass. That includes the pull requests opened by the change-request agent.

A few long comparisons, marked `[Trait("Category", "Slow")]`, are left out of that check. [.github/workflows/nightly.yml](.github/workflows/nightly.yml) runs every .NET test each night, those included, and names any that fail in its summary. Locally, `dotnet test MonteCarlo.sln` runs everything, and adding `--filter "Category!=Slow"` runs the fast set.

The web app deploys to Azure via [.github/workflows/deploy-azure.yml](.github/workflows/deploy-azure.yml), triggered on every push to `master` that touches `MonteCarloSimulation.Web/**`, `MonteCarloSimulation.Core/**`, `MonteCarloSimulation.Optimizer/**`, the workflow file itself or the shared tests. Deploys run one at a time, and the newest merge is always the last one published. Each one:

1. Runs the same four groups of tests on the merged code. Nothing is published unless all of them pass.
2. Checks out the code and sets up .NET 10.
3. Publishes `MonteCarloSimulation.Web` in Release configuration.
4. Deploys the published output via `azure/webapps-deploy@v3` to the Azure Web App `montecarlo-otsconsulting`, authenticating with a publish profile stored in the `AZURE_WEBAPP_PUBLISH_PROFILE` GitHub secret.

Provisioned resources: resource group `rg-montecarlo`, region `westus2`, Web App `montecarlo-otsconsulting` (Linux, .NET 10), live at `https://montecarlo.otsconsulting.ai/` (custom domain, set up per [docs/azure-custom-domain.md](docs/azure-custom-domain.md)) and `https://montecarlo-otsconsulting.azurewebsites.net/`.

Only `MonteCarloSimulation.Web` (which references `MonteCarloSimulation.Core` directly) ships to Azure.

## Keys and secrets

No secret is committed to this repo. Each one lives in exactly one of the four places below, and **the Anthropic API key is stored in two of them**: when it's replaced or expires, update both.

| Secret | Stored in | Used by | Pipeline step | Where the value comes from |
|---|---|---|---|---|
| `Anthropic__ApiKey` | Azure App Service → `montecarlo-otsconsulting` → **Environment variables** | The web app, to compose change-request Jira stories ([ChangeRequestAgent.cs](MonteCarloSimulation.Web/ChangeRequestAgent.cs)) | 2 | An API key from the Anthropic Console (console.anthropic.com → API Keys). **Same key as `ANTHROPIC_API_KEY` below.** |
| `Jira__Email` | Azure App Service → Environment variables | The web app, to sign in to Jira ([JiraClient.cs](MonteCarloSimulation.Web/JiraClient.cs)) | 2 | The Atlassian account email the stories are created as. Not secret, but paired with the token. |
| `Jira__ApiToken` | Azure App Service → Environment variables | The web app, to create Jira stories (change requests and translation updates) | 2 | An Atlassian API token for that account (id.atlassian.com → Security → API tokens). Atlassian tokens expire. |
| `ChangeRequest__Passphrase` | Azure App Service → Environment variables | The web app: the change-request form (pencil), the Observe passphrase (and with it the Plus/Pro switches on Observe → Features) and the Translations page | 1 | Chosen by the site owner; shared with whoever may submit change requests. |
| `Tiers__Plus__AccessCode`, `Tiers__Pro__AccessCode` | Azure App Service → Environment variables | The web app: the access codes that unlock Plus and Pro ([Free, Plus and Pro](#free-plus-and-pro)) | — | Chosen by the site owner; shared with testers. Changing one signs out everyone who used the old code. |
| GitHub token | Jira → Project settings → Automation → "Trigger AI Agent on In Progress" → the web request's `Authorization` header | Jira, to send the `repository_dispatch` that starts the dispatcher | 4 | A GitHub personal access token allowed to trigger workflows on `esscott1/MonteCarlo`. Personal access tokens expire. |
| `ANTHROPIC_API_KEY` | GitHub → repo **Settings → Secrets and variables → Actions** | Claude Code in the AI handlers ([agent-title-change.yml](.github/workflows/agent-title-change.yml)) | 6 | Anthropic Console. **Same key as `Anthropic__ApiKey` above.** |
| `GITHUB_TOKEN` | Created by GitHub for each workflow run; nothing to store | The agent workflows, to push the branch and open the PR | 7 | GitHub Actions, automatically. |
| `JIRA_EMAIL` | GitHub → repo Settings → Secrets and variables → Actions | The agent workflows, to comment on the story and move it to In Review ([jira-report.sh](.github/scripts/jira-report.sh)) | 7 | The same Atlassian account email as `Jira__Email`. |
| `JIRA_API_TOKEN` | GitHub → repo Settings → Secrets and variables → Actions | The agent workflows, as above | 7 | An Atlassian API token for that account. **Renew it together with `Jira__ApiToken`** when they're the same token. |
| `AZURE_WEBAPP_PUBLISH_PROFILE` | GitHub → repo Settings → Secrets and variables → Actions | [deploy-azure.yml](.github/workflows/deploy-azure.yml), to deploy to the Web App | 7 | Azure portal → the Web App → **Download publish profile**. Replace it if the profile is reset. |

**How the web app finds its settings:** the app reads configuration keys like `Anthropic:ApiKey`. On Azure's Linux App Service, the colon becomes a double underscore in the environment variable's name, so that key is set as `Anthropic__ApiKey`. Non-secret Jira settings (`BaseUrl`, `ProjectKey`, `IssueType`) are committed in [appsettings.json](MonteCarloSimulation.Web/appsettings.json). If `Anthropic__ApiKey` or `Jira__ApiToken` is missing, the change-request form answers "Change requests are not configured on this server". If either is set but invalid or expired, it answers "The change request could not be completed".

**Running locally:** keep the same web-app values in .NET user secrets (the project's `UserSecretsId` is in [MonteCarloSimulation.Web.csproj](MonteCarloSimulation.Web/MonteCarloSimulation.Web.csproj)), using the colon form, for example `dotnet user-secrets set "Anthropic:ApiKey" "<key>" --project MonteCarloSimulation.Web`.

**Separate from the app:** the Claude Code `jira-commit` skill reaches Jira through the Atlassian MCP connector, signed in through Claude, not through any of the secrets above.

## License

This repository is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may read, run and modify the code for noncommercial purposes such as personal study, research and hobby projects. Commercial use, including offering this software or a modified version of it as a paid or hosted service, is not permitted without separate written permission from the copyright holder.

Required Notice: Copyright (c) 2026 Eric Scott (https://montecarlo.otsconsulting.ai)

Third-party material keeps its own license: the committed copy of the LifeAnnuities.us SPIA Payout Index ([SpiaPayoutIndex.seed.json](MonteCarloSimulation.Web/SpiaPayoutIndex.seed.json)) is under CC BY 4.0, not the PolyForm license. See [NOTICE.md](NOTICE.md).
