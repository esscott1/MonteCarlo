// Optimize's hand-back of the Scenario runner's annuity rows (#151): which rows the visitor entered stay, and the facts
// the note gives for each planned purchase Optimize replaced (optimum.replacedPurchases, by index into the request's
// annuities, in the order decided). No DOM, no text of its own: app.js removes the rows and words the note.
// tools/handoff-annuities/handoff-annuities.test.mjs pins it.
window.HandoffAnnuities = (() => {
    // `entered`: the request's annuities, as sent. Returns { keep, replaced }: keep, the indexes of the rows that stay, in
    // order; replaced, one { n, price, date, account } per removed row (n its row number as entered, price its investment,
    // date its purchase date, account its paidWith). Without replacedPurchases every row stays.
    function kept(entered, optimum) {
        const rows = entered ?? [];
        const replaced = (optimum?.replacedPurchases ?? [])
            .map((r) => r.annuityIndex)
            .filter((i) => Number.isInteger(i) && i >= 0 && i < rows.length);
        return {
            keep: rows.map((_, i) => i).filter((i) => !replaced.includes(i)),
            replaced: replaced.map((i) => ({ n: i + 1, price: rows[i].investment, date: rows[i].purchaseDate, account: rows[i].paidWith })),
        };
    }

    return { kept };
})();
