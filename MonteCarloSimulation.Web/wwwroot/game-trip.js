// The Scenario runner's Game tab plays one run as a road trip (game.js draws it). This turns a finished run into that
// trip: which run a market button plays, and for each of its years the money spent against the money wanted, the
// balance as a charge, what recharged it, the year's returns and the signs it passes, then how the trip ends: at the
// finish, at the end of the plan having fallen short, or at a brick wall when nothing is left and nothing comes in. No DOM and
// no text of its own; it calculates nothing financial, only reads the results, RunStory's ranking and shortfall and
// LifePhases' phases.
window.GameTrip = (() => {
    const MARKETS = ['worst', 'p10', 'p50', 'p90', 'best'];
    const SHARES = { p10: 0.1, p50: 0.5, p90: 0.9 };
    // A visitor without the game feature gets this many years of the 50th percentile run
    const PREVIEW_YEARS = 3;

    const yearOf = (date) => Number(date.slice(0, 4));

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

    // What recharged the gauge in a year, each source with one payment's amount before tax: the year's total over its
    // number of payments (several annuities added together); money arriving comes once, so it's the whole amount
    function rechargeOf(yd) {
        const recharge = [];
        if (yd.socialSecurityIncome > 0) {
            recharge.push({ key: 'socialSecurity', amount: yd.socialSecurityIncome / Math.max(1, yd.socialSecurityMonths ?? 0) });
        }
        if (yd.annuityIncome > 0) {
            const each = yd.annuityIncomeEach ?? [];
            const counts = yd.annuityPaymentsEach ?? [];
            const known = each.length > 0 && each.every((income, i) => !(income > 0) || counts[i] > 0);
            const amount = known
                ? each.reduce((sum, income, i) => sum + (income > 0 ? income / counts[i] : 0), 0)
                : yd.annuityIncome / Math.max(1, yd.annuityPayments ?? 0);
            recharge.push({ key: 'annuity', amount });
        }
        if ((yd.wageIncome ?? 0) > 0) recharge.push({ key: 'pay', amount: yd.wageIncome / Math.max(1, yd.wageMonths ?? 0) });
        const arrived = (yd.moneyArrivedAfterTax ?? 0) + (yd.moneyArrivedTaxDeferred ?? 0);
        if (arrived > 0) recharge.push({ key: 'moneyArriving', amount: arrived });
        return recharge;
    }

    // The year the trip ends at a brick wall: the first from which, to the end of the plan, nothing is left, nothing was
    // spent and no income or money arrives. -1 when there's no such year (most runs that fall short have none).
    function wallIndex(all) {
        let wall = -1;
        for (let i = all.length - 1; i >= 0; i--) {
            const year = all[i];
            if (year.recharge.length > 0 || year.spent >= 0.5 || year.balance >= 0.5) break;
            wall = i;
        }
        return wall;
    }

    // view: app.js's finished results. market: one of MARKETS. preview: the trip for a visitor without the feature.
    // A run that fell short carries on (its laterYears, issue #187): the trip plays those years too, rough where the year
    // fell short, to the end of the plan ('arrived') or to the wall.
    function build(view, market, { preview = false } = {}) {
        const played = preview ? 'p50' : market;
        const run = pick(view.output.result.runs, played);
        return tripOf(view, run, { preview, market: played });
    }

    // The trip of one given run of the view's results (Play the game replays a run it already picked, issue #190).
    // market: the name the trip carries.
    function tripOf(view, run, { preview = false, market = null } = {}) {
        const { parameters: p, output: o } = view;
        const played = market;
        if (!run || run.years.length === 0) return null;
        const bands = o.balanceBands;
        const startBalance = bands[0].middle;
        const firstYear = run.years[0].calendarYear;
        const birthYear = yearOf(p.birthdate);
        const signs = planSigns(view, firstYear, !preview);
        const details = run.years.concat(run.laterYears ?? []);
        // What each short year spent. A failed run without the list (built by hand) fell short in its failure year, by
        // what its income alone left unmet.
        const spentIn = new Map((run.shortYears ?? []).map((entry) => [entry.year, entry.spent]));
        if (run.failed && spentIn.size === 0) {
            const yd = run.years[run.years.length - 1];
            spentIn.set(yd.year, Math.max(0, yd.withdrawal - window.RunStory.yearShortfall(yd).short));
        }

        // Each model year's inflation factor (the engine's, #197): what turns its dollars back into today's. A result
        // without them shows its future dollars as they are.
        const factors = o.inflationFactors ?? [];

        const all = details.map((yd) => {
            const short = spentIn.has(yd.year);
            const months = yd.yearFraction * 12;
            const desired = yd.withdrawal;
            const spent = short ? Math.min(desired, Math.max(0, spentIn.get(yd.year))) : desired;
            const balance = Math.max(0, yd.balance);
            const inflation = factors[yd.year] > 0 ? factors[yd.year] : 1;
            const monthlySpent = months > 0 ? spent / months : 0;
            const monthlyDesired = months > 0 ? desired / months : 0;
            return {
                calendarYear: yd.calendarYear,
                age: yd.calendarYear - birthYear,
                months,
                spent,
                desired,
                monthlySpent,
                monthlyDesired,
                inflation,
                monthlySpentToday: monthlySpent / inflation,
                monthlyDesiredToday: monthlyDesired / inflation,
                balance,
                charge: startBalance > 0 ? balance / startBalance : null,
                recharge: rechargeOf(yd),
                returns: preview ? null : returnsOf(yd, p.assetMix),
                signs: signs.filter((sign) => sign.year === yd.calendarYear).map(({ year, date, ...sign }) => sign),
                rough: short,
            };
        });

        // Whether each year's balance, as shown, ended above or below the year before's; the first year has neither
        all.forEach((year, i) => {
            const change = i === 0 ? 0 : Math.round(year.balance) - Math.round(all[i - 1].balance);
            year.balanceDirection = change > 0 ? 'up' : change < 0 ? 'down' : null;
        });

        const shortYears = all.filter((year) => year.rough).length;
        const wall = run.failed ? wallIndex(all) : -1;
        const cut = preview && all.length > PREVIEW_YEARS;
        const walled = wall >= 0 && (!cut || wall < PREVIEW_YEARS);
        const years = walled ? all.slice(0, wall + 1) : cut ? all.slice(0, PREVIEW_YEARS) : all;
        let ending;
        if (walled) {
            ending = { kind: 'wall', year: all[wall].calendarYear, age: all[wall].age };
        } else if (cut) {
            ending = { kind: 'preview' };
        } else {
            const end = bands[bands.length - 1].date;
            const age = Math.floor((Date.parse(end) - Date.parse(p.birthdate)) / (365.25 * 864e5));
            ending = run.failed
                ? { kind: 'arrived', year: yearOf(end), age, balance: all[all.length - 1].balance, shortYears }
                : { kind: 'finish', year: yearOf(end), age, balance: run.endingBalance };
        }
        return { market: played, runIndex: o.result.runs.indexOf(run), startBalance, startMonthly: (p.withdrawal ?? 0) / 12, years, ending };
    }

    // The two speedometers' scales (Play the game, #197), each from 0 to its maximum: today's dollars to twice the
    // plan's starting monthly spend, so that spend is in the middle, and future dollars to four times it, which leaves
    // room for a long plan's inflation. A plan that starts at 0 has no such scale: then each runs to a quarter above
    // the trip's largest planned month. The caller keeps them for the whole trip, whatever is decided on the road.
    function dials(trip) {
        const start = trip.startMonthly;
        if (start > 0) return { today: { max: 2 * start }, future: { max: 4 * start } };
        const most = (field) => 1.25 * Math.max(1, ...trip.years.map((year) => year[field]));
        return { today: { max: most('monthlyDesiredToday') }, future: { max: most('monthlyDesired') } };
    }

    // A scale's maximum as its label: thousands with K, one decimal unless whole ("16K", "13.2K"); whole dollars
    // below 1,000
    function maxLabel(value) {
        if (value < 1000) return String(Math.round(value));
        const thousands = Math.round(value / 100) / 10;
        return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}K`;
    }

    return { MARKETS, PREVIEW_YEARS, pick, build, tripOf, dials, maxLabel };
})();
