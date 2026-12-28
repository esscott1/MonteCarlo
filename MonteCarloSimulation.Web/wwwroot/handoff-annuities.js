// Optimize's hand-back of the Scenario runner's annuity rows (#151): which rows the visitor entered stay, and the facts
// the note gives for each planned purchase Optimize replaced (optimum.replacedPurchases, by index into the request's
// annuities, in the order decided). No DOM, no text of its own: app.js removes the rows and words the note.
// tools/handoff-annuities/handoff-annuities.test.mjs pins it.
window.HandoffAnnuities = (() => {
    // `entered`: the request's annuities, as sent. Returns { keep, replaced }: keep, the indexes of the rows that stay, in
    // order; replaced, one { n, price, date, account, unbought, boughtInFull } per removed row (n its row number as
    // entered, price its investment, date its purchase date, account its paidWith; unbought when the plan keeping it bought
    // it in full too rarely to keep it, boughtInFull the share of Optimize's markets that did). Without replacedPurchases
    // every row stays.
    function kept(entered, optimum) {
        const rows = entered ?? [];
        const replaced = (optimum?.replacedPurchases ?? [])
            .filter((r) => Number.isInteger(r.annuityIndex) && r.annuityIndex >= 0 && r.annuityIndex < rows.length);
        const indexes = replaced.map((r) => r.annuityIndex);
        return {
            keep: rows.map((_, i) => i).filter((i) => !indexes.includes(i)),
            replaced: replaced.map((r) => {
                const row = rows[r.annuityIndex];
                return {
                    n: r.annuityIndex + 1, price: row.investment, date: row.purchaseDate, account: row.paidWith,
                    unbought: !!r.unbought, boughtInFull: r.boughtInFullShare ?? null,
                };
            }),
        };
    }

    return { kept };
})();
