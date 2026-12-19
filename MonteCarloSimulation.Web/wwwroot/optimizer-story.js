// The Optimizer's result as facts, for Gordon (gordon-optimizer.js): the same figures the recommendation card and the
// claiming-age table show, per month where the page shows them per month. No DOM, no text of its own: facts(view) reads
// optimal.js's view, and an error's message is the page's own translation of the server's.
window.OptimizerStory = (() => {
    const perMonth = (annual) => Math.round(annual / 12);

    function purchaseFacts(p) {
        return {
            amount: p.amount,
            monthlyPayment: p.monthlyPayment,
            funding: p.source?.funding ?? 'TaxDeferred',
            costOfLivingIncrease: p.annualIncrease > 0,
            monthlySpendWithout: perMonth(p.spendWithout),
            monthlySpendWith: perMonth(p.spendWith),
            // What the purchase adds a month, as the card's two figures differ, so Gordon never subtracts
            monthlySpendAdded: perMonth(p.spendWith) - perMonth(p.spendWithout),
            rateAsOf: p.rateAsOf,
            ...(p.purchaseDate ? { purchaseDate: p.purchaseDate, moneyArrivingRow: (p.arrivalIndex ?? 0) + 1 } : {}),
            ...(p.source?.brokerageSaleTax > 0 ? { brokerageSaleTax: p.source.brokerageSaleTax } : {}),
        };
    }

    // A finished search (optimal.js's view) as facts; { ok: false, message } when it didn't finish
    function facts(view) {
        if (view?.kind === 'errors') {
            const first = Object.values(view.errors ?? {}).flat()[0];
            return { ok: false, message: first ? I18n.translateServerMessage(first) : null };
        }
        if (view?.kind !== 'stream') return { ok: false, message: null };
        if (view.teaser) {
            const t = view.teaser;
            return { ok: true, teaser: true, monthlyLow: t.monthlyLow, monthlyHigh: t.monthlyHigh, annuityGainMonthly: t.annuityGainMonthly ?? null };
        }
        const o = view.optimum;
        if (!o) return { ok: false, message: view.stopped ? 'The search stopped before it finished.' : null };
        const r = o.recommended;
        const purchase = o.purchase?.amount > 0 ? purchaseFacts(o.purchase) : null;
        return {
            ok: true,
            markets: view.start?.paths ?? null,
            monthlySpend: perMonth(r.spendAtMidpoint),
            monthlySpendRange: { at85: perMonth(r.spendAt85), at80: perMonth(r.spendAt80) },
            verifiedSurvivalRate: o.verifiedSurvivalRate,
            inTargetRange: o.verifiedSurvivalRate >= 0.8 && o.verifiedSurvivalRate <= 0.85,
            socialSecurity: { age: r.age, startDate: r.startDate, monthly: Math.round(r.monthlyBenefit), totalReceived: Math.round(r.totalSocialSecurity) },
            withdrawalOrder: r.withdrawalStrategy,
            rothConversionLine: r.rothConversionTarget,
            annuityPurchase: purchase,
            annuityPurchaseWeighed: !!o.purchase,
            arrivalPurchases: (o.arrivalPurchases ?? []).map(purchaseFacts),
            claimingAges: o.claimingAges.map((a) => ({ age: a.age, startDate: a.startDate, monthlyBenefit: Math.round(a.monthlyBenefit), monthlySpend: perMonth(a.spendAtMidpoint) })),
            notWeighed: (o.notWeighed ?? []).map((a) => ({ age: a.age, startDate: a.startDate, reason: 'before 67 while still working' })),
        };
    }

    return { facts };
})();
