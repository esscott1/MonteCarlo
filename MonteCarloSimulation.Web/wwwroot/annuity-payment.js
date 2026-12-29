// The arithmetic behind an annuity row's monthly payment on the Scenario runner (#161): the rate /api/spia-rate gives per
// $100,000, for the age on the purchase date and a DIA's wait, times the price. No DOM, no text of its own: app.js keeps
// each row in step with it. tools/annuity-payment/annuity-payment.test.mjs pins it.
window.AnnuityPayment = (() => {
    // A COLA annuity's first year pays 10% less than a level one for the same money (Core's Annuity.ColaFirstYearFactor;
    // PagesTests keeps them equal)
    const COLA_FACTOR = 0.9;
    const MAX_AGE = 120;
    const MAX_WAIT = 24;

    // Years from the birthdate to the purchase date (both yyyy-mm-dd), counted as the Optimizer does (days / 365.25), held
    // to the ages the rate service takes
    function age(birthdate, purchaseDate) {
        const years = (Date.parse(purchaseDate) - Date.parse(birthdate)) / (365.25 * 86_400_000);
        return Math.min(MAX_AGE, Math.max(0, years));
    }

    // Whole months from the purchase to the first payment, 0 to 24
    function waitMonths(purchaseDate, startDate) {
        const [y1, m1, d1] = purchaseDate.split('-').map(Number);
        const [y2, m2, d2] = startDate.split('-').map(Number);
        const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
        return Math.min(MAX_WAIT, Math.max(0, months));
    }

    // The monthly payment in whole dollars, rounded once, or null without a rate and a price above 0
    function monthly(per100k, price, cola) {
        if (!(per100k > 0) || !(price > 0) || !Number.isFinite(per100k * price)) return null;
        return Math.round(per100k * price / 100_000 * (cola ? COLA_FACTOR : 1));
    }

    // The same payment, give or take the rounding of the page or an older link
    function matches(a, b) {
        return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1;
    }

    return { COLA_FACTOR, age, waitMonths, monthly, matches };
})();
