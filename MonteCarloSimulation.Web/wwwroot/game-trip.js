// The Scenario runner's Game tab plays one run as a road trip (game.js draws it). This turns a finished run into that
// trip: which run a market button plays, and for each of its years the money spent against the money wanted, the
// balance as a charge, what recharged it, the year's returns and the signs it passes, then how the trip ends. No DOM and
// no text of its own; it calculates nothing financial, only reads the results, RunStory's ranking and shortfall and
// LifePhases' phases.
window.GameTrip = (() => {
    const MARKETS = ['worst', 'p10', 'p50', 'p90', 'best'];
    const SHARES = { p10: 0.1, p50: 0.5, p90: 0.9 };
    // A visitor without the game feature gets this many years of the 50th percentile run
    const PREVIEW_YEARS = 3;

    const yearOf = (date) => Number(date.slice(0, 4));
    const wholeAge = (ageInYear) => Math.floor(ageInYear + 0.005);

    // The run a market button plays: its place in the ranking the results summary uses
    function pick(runs, market) {
        const order = window.RunStory.ranked(runs);
        if (order.length === 0) return null;
        if (market === 'worst') return order[0];
        if (market === 'best') return order[order.length - 1];
        return window.RunStory.at(order, SHARES[market]);
    }

    // The phase and event signs of the run's own plan, each { year, date, type: 'phase', key } or { year, date, type:
    // 'event', kind, name }, in date order. A sign dated before the plan's first year stands in that year.
    function planSigns(view, firstYear, withEvents) {
        const { parameters: p, request } = view;
        const ages = view.phaseAges ?? window.LifePhases.DEFAULT_AGES;
        const phases = window.LifePhases.phases({
            birthdate: p.birthdate, planStart: p.retirementDate, years: p.years, lastDayOfWork: p.employment?.end ?? null, ...ages,
        }).map((phase) => ({ date: phase.start, type: 'phase', key: phase.key }));
        const events = withEvents
            ? (request?.spendingEvents ?? []).filter((event) => event.date).map((event) => ({
                date: event.date, type: 'event', kind: event.kind, name: (event.name ?? '').trim(),
            }))
            : [];
        return [...phases, ...events]
            .map((sign, place) => ({ ...sign, place, year: Math.max(firstYear, yearOf(sign.date)) }))
            .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.place - b.place))
            .map(({ place, ...sign }) => sign);
    }

    // The year's return per asset class the plan holds; null when the results carry none
    function returnsOf(yd, mix) {
        if (yd.stockReturn == null || yd.bondReturn == null || yd.cashReturn == null) return null;
        const held = (weight) => !mix || weight > 0;
        const returns = {};
        if (held(mix?.stockWeight)) returns.stocks = yd.stockReturn;
        if (held(mix?.bondWeight)) returns.bonds = yd.bondReturn;
        if (held(mix?.cashWeight)) returns.cash = yd.cashReturn;
        return returns;
    }

    // view: app.js's finished results. market: one of MARKETS. preview: the trip for a visitor without the feature.
    function build(view, market, { preview = false } = {}) {
        const { parameters: p, output: o } = view;
        const played = preview ? 'p50' : market;
        const run = pick(o.result.runs, played);
        if (!run || run.years.length === 0) return null;
        const bands = o.balanceBands;
        const startBalance = bands[0].middle;
        const lastIndex = run.years.length - 1;
        const firstYear = run.years[0].calendarYear;
        const signs = planSigns(view, firstYear, !preview);

        const all = run.years.map((yd, i) => {
            const failedHere = run.failed && i === lastIndex;
            const shortfall = failedHere ? window.RunStory.yearShortfall(yd) : null;
            const months = yd.yearFraction * 12;
            const desired = yd.withdrawal;
            const spent = shortfall ? Math.max(0, desired - shortfall.short) : desired;
            const balance = Math.max(0, yd.balance);
            const recharge = [];
            if (yd.socialSecurityIncome > 0) recharge.push('socialSecurity');
            if (yd.annuityIncome > 0) recharge.push('annuity');
            if ((yd.wageIncome ?? 0) > 0) recharge.push('pay');
            if ((yd.moneyArrivedAfterTax ?? 0) + (yd.moneyArrivedTaxDeferred ?? 0) > 0) recharge.push('moneyArriving');
            return {
                calendarYear: yd.calendarYear,
                age: wholeAge(yd.ageInYear),
                months,
                spent,
                desired,
                monthlySpent: months > 0 ? spent / months : 0,
                monthlyDesired: months > 0 ? desired / months : 0,
                balance,
                charge: startBalance > 0 ? balance / startBalance : null,
                recharge,
                returns: preview ? null : returnsOf(yd, p.assetMix),
                signs: signs.filter((sign) => sign.year === yd.calendarYear).map(({ year, date, ...sign }) => sign),
                rough: failedHere,
            };
        });

        const cut = preview && all.length > PREVIEW_YEARS;
        const years = cut ? all.slice(0, PREVIEW_YEARS) : all;
        let ending;
        if (cut) {
            ending = { kind: 'preview' };
        } else if (run.failed) {
            const yd = run.years[lastIndex];
            const s = window.RunStory.yearShortfall(yd);
            ending = {
                kind: 'shortfall', year: yd.calendarYear, age: wholeAge(yd.ageInYear), short: s.short, share: s.share,
                stillReceived: s.net, locked: yd.ageEligible === false && yd.balance > 0,
            };
        } else {
            const end = bands[bands.length - 1].date;
            const age = Math.floor((Date.parse(end) - Date.parse(p.birthdate)) / (365.25 * 864e5));
            ending = { kind: 'finish', year: yearOf(end), age, balance: run.endingBalance };
        }
        return { market: played, runIndex: o.result.runs.indexOf(run), startBalance, years, ending };
    }

    return { MARKETS, PREVIEW_YEARS, pick, build };
})();
