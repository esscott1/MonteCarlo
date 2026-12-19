# Quickstart: checking #134

## Build and test

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
```

## Browser check (Optimal page, as a Plus visitor)

Run `dotnet run --project MonteCarloSimulation.Web` with a throwaway code in the environment variable `Tiers__Plus__AccessCode`, enter it on `/access.html`, then open `/optimal.html` (167 markets is enough). Watch the requests to `/api/optimal`.

1. Find optimal on the defaults. It buys a plan-start annuity with Tax Deferred money: Tax Deferred shows 0 with its note, and the Annuity tab shows the purchase and a **Remove this annuity** button.
2. Select Remove. Tax Deferred shows the amount entered before the run, its note is gone, the Annuity tab shows no purchase, the list after money arrives is hidden, and the status line says it was removed. The card is unchanged.
3. Change another input (for example the horizon) and Find optimal. The request's balances are the ones entered, and the Optimizer decides afresh.
4. Set Tax Deferred to 200,000 and Brokerage to 1,000,000 so it buys with after-tax money, then Remove: Brokerage (and Roth, if it paid) show their entered amounts.
5. Switch to Spanish after Remove: the button and status line are in Spanish, and the removed state stays.
6. As a Free visitor (no code): the teaser card shows and Remove never appears.
7. Untick Consider buying an annuity and run: no purchase, no Remove button.
8. Tab to the Remove button and press Enter: it works the same.
