# Quickstart: checking Gordon end to end

## Automated

```bash
dotnet test MonteCarlo.sln                                   # Web tests use a fake model: no Azure needed
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs    # from Git Bash
```

They cover: the feature lock and the switches, the hourly quota and question budgets, message-size and run limits, the stream's events, the settings API and its ranges, usage counts, the tools offered per page and feature, transcript trimming, and the browser's tool runner through a fake page (`tools/gordon/`).

The live evaluation (`GordonLiveTests`: SC-002, every figure Gordon quotes appears in the conversation; SC-003, the reply starts within 3 seconds; off-topic and injection attempts declined without a tool) runs only on demand, against the real deployment, after `az login` with `Gordon__Endpoint` and `Gordon__Deployment` set in the environment (without them it skips itself, and CI filters it out). On a machine also signed in to Azure elsewhere (Visual Studio, another tenant), set `AZURE_TENANT_ID` to the CLI's tenant as well, or the model answers 400 "Token tenant ... does not match resource tenant":

```bash
dotnet test MonteCarloSimulation.Web.Tests --filter Category=Live
```

## Infrastructure (owner applies)

1. From `infra/foundry/` with an untracked `terraform.tfvars`: `terraform init`, then `terraform plan -out gordon.tfplan`.
2. Expected plan: **1 to add** (the Haiku deployment), **0 to change or destroy**. Anything else stops the rollout (FR-029).
3. The owner runs `terraform apply gordon.tfplan`, then the `next_step` output's command, which sets `Gordon__Endpoint` and `Gordon__Deployment` on the Web App.

## By hand (local)

1. `az login` (so `DefaultAzureCredential` gets a token locally; the operator's role on the Foundry account is in the Terraform), set `Gordon:Endpoint` and `Gordon:Deployment` with `dotnet user-secrets` or `appsettings.Development.json`, then `dotnet run --project MonteCarloSimulation.Web` and open http://localhost:5091.
2. **Free:** no launcher on the Scenario runner or the Optimizer; `POST /api/gordon/turn` is a 403.
3. Enter the Plus code on `/access.html`: the launcher appears on the open pages without a reload.
4. **US1:** on the Scenario runner, describe a household in one message. The inputs fill, the run starts with no confirmation, and Gordon's figures match the results summary.
5. **US2:** ask "what if I retire two years later?" (the plan start moves, a new run, a comparison), then "how much can I safely spend?" (Optimize runs).
6. **US3:** on the Optimizer, ask for the most you can spend (Find optimal runs; the card's figures are quoted), then "run it in the Scenario runner": the conversation continues there.
7. **US5:** on Observe, set questions per hour to 2; the third question is refused with a time. Switch the AI off: the Scenario runner's Gordon becomes the scripted guide, the Optimizer's shows the note. Put both back.
8. Switch the page to Spanish mid-conversation: the next reply is in Spanish.
9. After a deploy: wait about 60 seconds, then repeat steps 2-4 on both live addresses.
