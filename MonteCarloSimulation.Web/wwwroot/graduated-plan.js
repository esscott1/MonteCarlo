// The Optimal page's withdrawal changes (#156), as arithmetic: no DOM, no text. Each change is { year, monthly }, a change
// to the monthly spending in today's dollars, plus or minus, from January 1 of its year; changes build on each other in
// year order, as the engine applies them (WithdrawalOffsets: max(0, start + the changes so far)). optimal.js shows the
// running changes and amounts from here and hands the runner its totals. tools/graduated-plan/graduated-plan.test.mjs
// pins it.
window.GraduatedPlan = (() => {
    const byYear = (changes) => [...changes].sort((a, b) => a.year - b.year);

    // Each change's running change from the start, in year order
    function running(changes) {
        let sum = 0;
        return byYear(changes).map((change) => ({ year: change.year, running: (sum += change.monthly) }));
    }

    // Each change's monthly amount with this start (never below 0), and the first year the changes add up to more than
    // the start (null if none)
    function amounts(startMonthly, changes) {
        let firstZeroYear = null;
        const rows = running(changes).map(({ year, running: change }) => {
            const monthly = startMonthly + change;
            if (monthly < 0 && firstZeroYear === null) firstZeroYear = year;
            return { year, monthly: Math.max(0, monthly) };
        });
        return { rows, firstZeroYear };
    }

    // The Scenario runner's rows for the hand-off: each year's monthly total in whole dollars, times 12 (annual, as its
    // request has them)
    function totals(startMonthly, changes) {
        return amounts(startMonthly, changes).rows.map(({ year, monthly }) => ({ year, amount: Math.round(monthly) * 12 }));
    }

    return { running, amounts, totals };
})();
