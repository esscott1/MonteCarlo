# Quickstart: checking the feature

## Automated

```bash
dotnet test MonteCarloSimulation.Web.Tests
node --test tools/annuity-payment/annuity-payment.test.mjs tools/i18n/i18n.test.mjs
cd tests/browser && npx playwright test flows/annuity-payment.spec.js flows/fields-runner.spec.js flows/optimizer-handoff.spec.js
```

Then the full sets: `dotnet test MonteCarlo.sln`, the Node tests from Git Bash, and `npm test` in `tests/browser`.

## By hand

Run `dotnet run --project MonteCarloSimulation.Web` and enter a Plus code on `/access.html`.

1. **The reported case.** Find an optimal plan that buys an annuity and open it in the Scenario runner. Change its price to 400,000 and its purchase date to 3 years later, then press Run at once. The payment and the results' annuity line both show the table's payment for 400,000 at the later age.
2. **Own quote.** Check the box, type 3,000, change the price and tick the COLA. The payment stays at 3,000. Uncheck: the table's payment returns.
3. **Estimates.** Change the annuity to a DIA. The payment rises and the line says it's an estimate. Try a purchase after age 80.
4. **Lookup fails.** In the browser's tools, block `/api/spia-rate`, change the purchase date by several years and press Run. The Annuity tab opens with the message. Unblock and press Run: it runs.
5. **Links.** Share a run with a typed quote and open the link: the box is checked with that quote. Share one without: it's unchecked.
6. **Spanish.** Repeat 3 and 4 in Spanish.
