// Play the game from a planner page (#200; specs/040-game-start-fresh/contracts/game-launch.md): the Scenario runner and
// the Spending Optimizer open the game in a new tab with the inputs they hold, as a saved inputs file (inputs-file.js), so
// the game treats them exactly as an uploaded one. The launch goes through the tab's session: a tab opened by a script
// starts with a copy of its opener's sessionStorage, so the planner page writes the launch, opens the game and removes its
// own copy at once, and the game removes the other as it reads it. Nothing is sent anywhere or left behind.
//
// No text here: tools/game-launch/game-launch.test.mjs covers it. Loaded after inputs-file.js.
window.GameLaunch = (() => {
    const STORE = 'playLaunch';
    const VERSION = 1;
    const HASH = '#launch';
    const FROM = ['runner', 'optimizer'];

    // Opens the game with a plan. Call it within the visitor's click: a tab opened later may be blocked as a pop-up.
    //   from     the page it comes from, 'runner' or 'optimizer'
    //   page     whose file the inputs are: 'runner', or 'optimizer' for Thomas to ask what they lack
    //   day      today, yyyy-mm-dd
    //   inputs   { shared, [page] }, as the page's Save inputs reads them
    // Returns whether the tab opened.
    function open({ from, page, day, inputs }) {
        try {
            const file = window.InputsFile.build(page, day, inputs);
            window.sessionStorage.setItem(STORE, JSON.stringify({ version: VERSION, from, file }));
            return !!window.open(`play.html${HASH}`, '_blank');
        } catch {
            return false;
        } finally {
            try {
                window.sessionStorage.removeItem(STORE);
            } catch { /* no session storage: nothing was written */ }
        }
    }

    // The game's side, once as it loads: { launch: { from, file } } with the file as InputsFile.parse gives it,
    // { missing: true } when the address says a plan was sent and there's none to read, or {} for any other visit
    function take() {
        const expected = window.location.hash === HASH;
        if (expected) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
        let saved = null;
        try {
            saved = JSON.parse(window.sessionStorage.getItem(STORE) ?? 'null');
            window.sessionStorage.removeItem(STORE);
        } catch { /* unreadable: as if it weren't there */ }
        if (!expected) return {};
        if (saved?.version !== VERSION || !FROM.includes(saved.from)) return { missing: true };
        const { file } = window.InputsFile.parse(saved.file);
        return file ? { launch: { from: saved.from, file } } : { missing: true };
    }

    // A recommendation as a Scenario runner plan: the plan Run in Scenario runner hands over (optimal.js's
    // simulatorHandoff), rounded as it rounds.
    //   shared    the Optimizer page's shared inputs, with the visitor's own mix
    //   optimum   the result's optimum; mix: its mix decision, or null
    //   rateSex   whose rate its annuities were priced at, so the game's payments are the Optimizer's
    function recommended({ shared, optimum, mix, rateSex }) {
        const best = optimum.recommended;
        const percent = (share) => String(Number((share * 100).toFixed(4)));
        const annuity = (bought, purchaseDate) => ({
            type: 'spia', price: String(bought.amount), paidWith: bought.funding === 'AfterTax' ? 'afterTax' : 'taxDeferred',
            purchaseDate, cola: bought.annualIncrease > 0, ownQuote: false, rateSex,
        });
        return {
            shared: mix ? {
                ...shared,
                assets: {
                    ...shared.assets,
                    stockAllocation: percent(mix.chosen.stocks), bondAllocation: percent(mix.chosen.bonds), cashAllocation: percent(mix.chosen.cash),
                },
            } : shared,
            runner: {
                monthlySpending: String(Math.round(best.spendAtMidpoint / 12)),
                iterations: '99',
                socialSecurity: { startDate: best.startDate, monthlyAmount: String(Math.round(best.monthlyBenefit)) },
                annuities: [
                    ...(optimum.purchase?.amount > 0 ? [annuity(optimum.purchase, shared.balancesAsOf)] : []),
                    ...(optimum.arrivalPurchases ?? []).map((bought) => annuity(bought, bought.purchaseDate)),
                ],
            },
        };
    }

    return { STORE, open, take, recommended };
})();
