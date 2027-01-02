// Checks the Game tab's trip (wwwroot/game-trip.js; run by ci.yml: node --test): which run each market button plays,
// and a run's years, gauges, signs and ending as the tab shows them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const wwwroot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot');
const context = { window: {}, I18n: { translateServerMessage: (m) => m } };
for (const script of ['date-fields.js', 'life-phases.js', 'run-story.js', 'game-trip.js']) {
    vm.runInNewContext(readFileSync(join(wwwroot, script), 'utf8'), context);
}
const { GameTrip, RunStory } = context.window;
// Values made inside the VM have their own prototypes, which deepEqual tells apart
const plain = (value) => JSON.parse(JSON.stringify(value));

// A year as /api/run reports it, with only what the trip reads. Born July 7, 1969: 57 in 2027.
const year = (calendarYear, values = {}) => ({
    year: calendarYear - 2027, calendarYear, ageInYear: calendarYear - 1969 - 0.5, yearFraction: 1, withdrawal: 120000, irmaaSurcharge: 0, balance: 2e6,
    socialSecurityIncome: 0, socialSecurityTax: 0, annuityIncome: 0, annuityTax: 0, wageIncome: 0, ordinaryTaxAmount: 0,
    moneyArrivedAfterTax: 0, moneyArrivedTaxDeferred: 0, ageEligible: true, stockReturn: 0.1, bondReturn: 0.02, cashReturn: 0.03,
    ...values,
});
const lasting = (endingBalance, length = 38, each = () => ({})) => ({
    failed: false, endingBalance, years: Array.from({ length }, (_, i) => year(2027 + i, each(i))),
});
const failing = (length, lastValues = {}) => ({
    failed: true, endingBalance: 0,
    years: Array.from({ length }, (_, i) => year(2027 + i, i === length - 1 ? { balance: 0, ...lastValues } : {})),
});
// A run that fell short in its year `length` and carried on to the end of a 38-year plan. later(i) gives the values of
// the year with model index i; short lists what each short year spent (the failure year's by default).
const carried = (length, { failure = {}, later = () => ({}), short = null, plan = 38 } = {}) => ({
    failed: true, endingBalance: 0,
    years: Array.from({ length }, (_, i) => year(2027 + i, i === length - 1 ? { balance: 0, ...failure } : {})),
    laterYears: Array.from({ length: plan - length }, (_, i) => year(2027 + length + i, { balance: 0, ...later(length + i) })),
    shortYears: short ?? [{ year: length - 1, spent: 0 }],
});
const view = (runs, change = {}) => ({
    kind: 'results',
    parameters: {
        birthdate: '1969-07-07', retirementDate: '2027-01-01', years: 38, iterations: runs.length, withdrawal: 120000,
        assetMix: { stockWeight: 0.6, bondWeight: 0.3, cashWeight: 0.1 }, employment: null, ...change.parameters,
    },
    output: {
        result: { runs, outOfMoneyCount: runs.filter((r) => r.failed).length },
        balanceBands: [{ date: '2027-01-01', middle: change.start ?? 2e6, lower: 2e6 }, { date: '2065-01-01', middle: 3e6, lower: 1e5 }],
    },
    request: { spendingEvents: change.events ?? [] },
    phaseAges: change.phaseAges ?? { slowGoAge: 75, laterLifeAge: 85 },
});

// --- The market buttons ---

test('the five markets, in the buttons\' order', () => {
    assert.deepEqual(plain(GameTrip.MARKETS), ['worst', 'p10', 'p50', 'p90', 'best']);
});

test('each button plays the run at its place in the summary\'s ranking', () => {
    for (const count of [1, 5, 99, 1000]) {
        // Shuffled on purpose: run i ends with a balance that doesn't follow its position
        const runs = Array.from({ length: count }, (_, i) => lasting(((i * 7919) % count) * 1000 + 1, 2));
        const order = RunStory.ranked(runs);
        assert.equal(GameTrip.pick(runs, 'worst'), order[0]);
        assert.equal(GameTrip.pick(runs, 'p10'), order[Math.floor((count - 1) * 0.1)]);
        assert.equal(GameTrip.pick(runs, 'p50'), order[Math.floor((count - 1) * 0.5)]);
        assert.equal(GameTrip.pick(runs, 'p90'), order[Math.floor((count - 1) * 0.9)]);
        assert.equal(GameTrip.pick(runs, 'best'), order[count - 1]);
    }
    assert.equal(GameTrip.pick([], 'p50'), null);
});

test('the worst case is the run that fell short soonest; with none, the lowest ending balance', () => {
    const early = failing(9), late = failing(20), rich = lasting(5e6), poor = lasting(1e5);
    assert.equal(GameTrip.pick([rich, late, poor, early], 'worst'), early);
    assert.equal(GameTrip.pick([rich, late, poor, early], 'best'), rich);
    assert.equal(GameTrip.pick([rich, poor], 'worst'), poor);
    // Every run falling short: the best is the one that lasted longest
    assert.equal(GameTrip.pick([late, early], 'best'), late);
});

test('the 50th and 10th percentile trips are the markets the summary describes', () => {
    const runs = [...Array.from({ length: 4 }, (_, i) => failing(10 + i)), ...Array.from({ length: 6 }, (_, i) => lasting(1e6 + i * 1e5))];
    const facts = RunStory.facts(view(runs));
    const weak = GameTrip.build(view(runs), 'p10');
    // Built by hand, without later years: its one year short is the summary's, by the summary's amount
    const short = weak.years.filter((y) => y.rough);
    assert.equal(short.length, 1);
    assert.equal(short[0].calendarYear, facts.lowerShortYear);
    assert.equal(short[0].desired - short[0].spent, facts.lowerShort);
    const typical = GameTrip.build(view(runs), 'p50');
    assert.equal(facts.medianShortYear, null);
    assert.equal(typical.ending.kind, 'finish');
});

test('ties keep the runs\' own order', () => {
    const a = lasting(1e6), b = lasting(1e6), c = lasting(1e6);
    assert.equal(GameTrip.pick([a, b, c], 'worst'), a);
    assert.equal(GameTrip.pick([a, b, c], 'best'), c);
});

// --- A trip's years ---

test('a lasting run: a year per mile, spending on plan, and a finish with the ending balance', () => {
    const trip = GameTrip.build(view([lasting(3_250_000)]), 'p50');
    assert.equal(trip.years.length, 38);
    assert.equal(trip.startBalance, 2e6);
    assert.equal(trip.runIndex, 0);
    const first = trip.years[0];
    assert.equal(first.calendarYear, 2027);
    assert.equal(first.age, 58);   // the age reached in 2027, born in 1969
    assert.equal(first.spent, 120000);
    assert.equal(first.desired, 120000);
    assert.equal(first.monthlySpent, 10000);
    assert.equal(first.monthlyDesired, 10000);
    assert.equal(first.rough, false);
    assert.deepEqual(plain(trip.ending), { kind: 'finish', year: 2065, age: 95, balance: 3_250_000 });
});

test('the charge is the balance as a share of the start: 75%, above 100%, never below 0', () => {
    const balances = [1_500_000, 2_100_000, 8_240_000, -5];
    const trip = GameTrip.build(view([lasting(1, 4, (i) => ({ balance: balances[i] }))]), 'p50');
    assert.deepEqual(trip.years.map((y) => y.charge), [0.75, 1.05, 4.12, 0]);
    assert.equal(trip.years[3].balance, 0);
});

test('a starting balance of 0 has no percent', () => {
    const trip = GameTrip.build(view([lasting(1, 2, () => ({ balance: 40000 }))], { start: 0 }), 'p50');
    assert.equal(trip.years[0].charge, null);
    assert.equal(trip.years[0].balance, 40000);
});

test('a partial year\'s monthly figures use the months it covers', () => {
    const trip = GameTrip.build(view([lasting(1, 2, (i) => (i === 0 ? { yearFraction: 0.75, withdrawal: 90000 } : {}))]), 'p50');
    assert.equal(trip.years[0].months, 9);
    assert.equal(trip.years[0].monthlySpent, 10000);
    assert.equal(trip.years[1].months, 12);
});

test('a desired spend of 0 is 0 against 0', () => {
    const trip = GameTrip.build(view([lasting(1, 2, () => ({ withdrawal: 0 }))]), 'p50');
    assert.equal(trip.years[0].monthlySpent, 0);
    assert.equal(trip.years[0].monthlyDesired, 0);
    assert.equal(trip.years[0].rough, false);
});

test('each source that recharges the gauge, with one payment before tax', () => {
    const sources = [
        {},
        { socialSecurityIncome: 42000, socialSecurityMonths: 12 },
        { socialSecurityIncome: 17500, socialSecurityMonths: 5 },                    // a partial first year
        { annuityIncome: 27600, annuityPayments: 12 },
        { annuityIncome: 42000, annuityPayments: 12, annuityIncomeEach: [27600, 14400], annuityPaymentsEach: [12, 6] },
        { annuityIncome: 27600, annuityPayments: 12, annuityIncomeEach: [27600, 0], annuityPaymentsEach: [12, 0] },
        { wageIncome: 90000, wageMonths: 9 },
        { moneyArrivedAfterTax: 1e6 },
        { moneyArrivedAfterTax: 1e6, moneyArrivedTaxDeferred: 5e5 },
    ];
    const trip = GameTrip.build(view([lasting(1, sources.length, (i) => sources[i])]), 'p50');
    assert.deepEqual(plain(trip.years.map((y) => y.recharge)), [
        [],
        [{ key: 'socialSecurity', amount: 3500 }],
        [{ key: 'socialSecurity', amount: 3500 }],
        [{ key: 'annuity', amount: 2300 }],
        [{ key: 'annuity', amount: 4700 }],                                           // several annuities as one: 2,300 + 2,400
        [{ key: 'annuity', amount: 2300 }],
        [{ key: 'pay', amount: 10000 }],
        [{ key: 'moneyArriving', amount: 1e6 }],
        [{ key: 'moneyArriving', amount: 1.5e6 }],
    ]);
});

test('the sources keep their order: Social Security, annuity, pay, money arriving', () => {
    const all = { socialSecurityIncome: 12, socialSecurityMonths: 12, annuityIncome: 12, annuityPayments: 12, wageIncome: 12, wageMonths: 12, moneyArrivedAfterTax: 1 };
    const trip = GameTrip.build(view([lasting(1, 2, () => all)]), 'p50');
    assert.deepEqual(plain(trip.years[0].recharge.map((s) => s.key)), ['socialSecurity', 'annuity', 'pay', 'moneyArriving']);
});

test('the age on a marker is the age reached in its calendar year', () => {
    const trip = GameTrip.build(view([lasting(1, 38)], { parameters: { birthdate: '1972-12-31' } }), 'p50');
    assert.equal(trip.years.find((y) => y.calendarYear === 2035).age, 63);
    // The preview shows it too
    assert.equal(GameTrip.build(view([lasting(1, 38)]), 'p50', { preview: true }).years[0].age, 58);
});

// --- Falling short, and driving on ---

test('a run that falls short drives on to the end of the plan, rough only in its short years', () => {
    // Short in 2040 (income only), back on plan from 2041 once more money can be reached, short again in 2050
    const run = carried(14, {
        failure: { socialSecurityIncome: 36000, socialSecurityMonths: 12 },
        later: (i) => ({ balance: i === 37 ? 250000 : 400000 }),
        short: [{ year: 13, spent: 30000 }, { year: 23, spent: 90000 }],
    });
    const trip = GameTrip.build(view([run]), 'p50');
    assert.equal(trip.years.length, 38);
    assert.deepEqual(trip.years.filter((y) => y.rough).map((y) => y.calendarYear), [2040, 2050]);
    const first = trip.years[13];
    assert.equal(first.desired, 120000);
    assert.equal(first.spent, 30000);
    assert.equal(first.monthlySpent, 2500);
    assert.equal(trip.years[14].rough, false);
    assert.equal(trip.years[14].spent, 120000);
    assert.equal(trip.years[23].monthlySpent, 7500);
    assert.deepEqual(plain(trip.ending), { kind: 'arrived', year: 2065, age: 95, balance: 250000, shortYears: 2 });
});

test('an empty portfolio with income still coming drives on without a wall', () => {
    const income = { socialSecurityIncome: 42000, socialSecurityMonths: 12 };
    const run = carried(20, {
        failure: income, later: () => income,
        short: Array.from({ length: 19 }, (_, i) => ({ year: 19 + i, spent: 36000 })),
    });
    const trip = GameTrip.build(view([run]), 'p50');
    assert.equal(trip.years.length, 38);
    assert.equal(trip.years.filter((y) => y.rough).length, 19);
    assert.deepEqual(plain(trip.ending), { kind: 'arrived', year: 2065, age: 95, balance: 0, shortYears: 19 });
});

test('the wall stands in the first year from which nothing is left and nothing more comes in', () => {
    // 2036 spends the last of the money; from 2037 there's nothing
    const run = carried(10, { short: Array.from({ length: 29 }, (_, i) => ({ year: 9 + i, spent: i === 0 ? 50000 : 0 })) });
    const trip = GameTrip.build(view([run]), 'p50');
    assert.equal(trip.years.length, 11);
    assert.equal(trip.years[9].rough, true);
    assert.equal(trip.years[9].spent, 50000);
    assert.deepEqual(plain(trip.ending), { kind: 'wall', year: 2037, age: 68 });
});

test('a year at $0 with money still to arrive is driven, and the wall waits', () => {
    const run = carried(10, {
        later: (i) => (i === 14 ? { moneyArrivedAfterTax: 300000, balance: 300000 } : i > 14 && i < 17 ? { balance: 100000 } : {}),
        short: Array.from({ length: 29 }, (_, i) => ({ year: 9 + i, spent: 0 })).filter((s) => s.year < 15 || s.year > 16),
    });
    const trip = GameTrip.build(view([run]), 'p50');
    // Nothing in 2036-2040, money arrives in 2041, spent in 2042-2043, nothing again from 2044
    assert.equal(trip.ending.kind, 'wall');
    assert.equal(trip.ending.year, 2044);
    assert.equal(trip.years.length, 18);
    assert.deepEqual(trip.years.slice(9, 18).map((y) => y.rough), [true, true, true, true, true, true, false, false, true]);
});

test('a first year with nothing at all is the wall', () => {
    const trip = GameTrip.build(view([carried(1, { short: Array.from({ length: 38 }, (_, i) => ({ year: i, spent: 0 })) })]), 'p50');
    assert.equal(trip.years.length, 1);
    assert.deepEqual(plain(trip.ending), { kind: 'wall', year: 2027, age: 58 });
});

test('money locked before 59 and a half: short while locked, then back on plan', () => {
    const run = carried(2, {
        failure: { balance: 900000, ageEligible: false },
        later: () => ({ balance: 800000 }),
        short: [{ year: 1, spent: 20000 }, { year: 2, spent: 60000 }],
    });
    const trip = GameTrip.build(view([run]), 'p50');
    assert.equal(trip.years[1].charge, 0.45);
    assert.deepEqual(trip.years.slice(0, 5).map((y) => y.rough), [false, true, true, false, false]);
    assert.equal(trip.ending.kind, 'arrived');
    assert.equal(trip.ending.shortYears, 2);
});

test('a short year never shows more than its plan, or less than 0', () => {
    const run = carried(3, { later: () => ({ balance: 5 }), short: [{ year: 2, spent: 130000 }, { year: 3, spent: -4 }] });
    const trip = GameTrip.build(view([run]), 'p50');
    assert.equal(trip.years[2].spent, 120000);
    assert.equal(trip.years[3].spent, 0);
});

// --- Returns ---

test('each year has its returns for the classes held', () => {
    const all = GameTrip.build(view([lasting(1, 2)]), 'p50');
    assert.deepEqual(plain(all.years[0].returns), { stocks: 0.1, bonds: 0.02, cash: 0.03 });
    const stocksOnly = GameTrip.build(view([lasting(1, 2)], { parameters: { assetMix: { stockWeight: 1, bondWeight: 0, cashWeight: 0 } } }), 'p50');
    assert.deepEqual(plain(stocksOnly.years[0].returns), { stocks: 0.1 });
});

test('results without class returns give none', () => {
    const none = { stockReturn: undefined, bondReturn: undefined, cashReturn: undefined };
    assert.equal(GameTrip.build(view([lasting(1, 2, () => none)]), 'p50').years[0].returns, null);
});

// --- Signs ---

const signsByYear = (trip) => Object.fromEntries(trip.years.filter((y) => y.signs.length).map((y) => [y.calendarYear, plain(y.signs)]));

test('a phase sign stands in the year its phase starts, the one under way at the start of the road', () => {
    const trip = GameTrip.build(view([lasting(1)]), 'p50');
    assert.deepEqual(signsByYear(trip), {
        2027: [{ type: 'phase', key: 'goGo' }],
        2045: [{ type: 'phase', key: 'slowGo' }],
        2055: [{ type: 'phase', key: 'laterLife' }],
    });
});

test('a job gives Working years first, and the phases follow the ages of the run', () => {
    const working = view([lasting(1)], {
        parameters: { employment: { monthlyGross: 9000, start: '2027-01-01', end: '2031-06-30' } }, phaseAges: { slowGoAge: 72, laterLifeAge: 80 },
    });
    assert.deepEqual(signsByYear(GameTrip.build(working, 'p50')), {
        2027: [{ type: 'phase', key: 'working' }],
        2032: [{ type: 'phase', key: 'goGo' }],
        2042: [{ type: 'phase', key: 'slowGo' }],
        2050: [{ type: 'phase', key: 'laterLife' }],
    });
});

test('every event gets a sign in the year of its date, in date order with the phases', () => {
    const events = [
        { kind: 'other', name: ' New roof loan ends ', date: '2045-03-01', monthlyChange: -300, futureDollars: true },
        { kind: 'mortgage', date: '2036-05-01', monthlyChange: -500, futureDollars: true },
        { kind: 'medicare', date: '2034-07-01', premium: 1400, costs: 432, futureDollars: false },
        { kind: 'other', name: '', date: '2036-02-01', monthlyChange: 100, futureDollars: false },
    ];
    assert.deepEqual(signsByYear(GameTrip.build(view([lasting(1)], { events }), 'p50')), {
        2027: [{ type: 'phase', key: 'goGo' }],
        2034: [{ type: 'event', kind: 'medicare', name: '' }],
        2036: [{ type: 'event', kind: 'other', name: '' }, { type: 'event', kind: 'mortgage', name: '' }],
        2045: [{ type: 'phase', key: 'slowGo' }, { type: 'event', kind: 'other', name: 'New roof loan ends' }],
        2055: [{ type: 'phase', key: 'laterLife' }],
    });
});

test('a sign dated before the plan\'s first year stands at the start', () => {
    // Medicare's first of the month can be just before a plan that starts later in it
    const trip = GameTrip.build(view([lasting(1, 38, (i) => ({ calendarYear: 2035 + i }))], {
        parameters: { retirementDate: '2035-01-15' }, events: [{ kind: 'medicare', date: '2034-07-01' }],
    }), 'p50');
    assert.deepEqual(plain(trip.years[0].signs.filter((s) => s.type === 'event')), [{ type: 'event', kind: 'medicare', name: '' }]);
});

test('a trip that ends at the wall has no sign for a phase or event after it', () => {
    const run = carried(5, { short: Array.from({ length: 34 }, (_, i) => ({ year: 4 + i, spent: 0 })) });
    const trip = GameTrip.build(view([run], { events: [{ kind: 'mortgage', date: '2036-05-01' }] }), 'p50');
    assert.equal(trip.ending.kind, 'wall');
    assert.deepEqual(signsByYear(trip), { 2027: [{ type: 'phase', key: 'goGo' }] });
});

test('a run that drives on keeps the signs of its later years', () => {
    const income = { socialSecurityIncome: 42000, socialSecurityMonths: 12 };
    const run = carried(5, { failure: income, later: () => income });
    const trip = GameTrip.build(view([run], { events: [{ kind: 'mortgage', date: '2036-05-01' }] }), 'p50');
    assert.deepEqual(Object.keys(signsByYear(trip)), ['2027', '2036', '2045', '2055']);
});

// --- The preview ---

test('the preview is three years of the 50th percentile, without returns or event signs', () => {
    assert.equal(GameTrip.PREVIEW_YEARS, 3);
    const runs = [carried(5), lasting(1e6), lasting(2e6)];
    const events = [{ kind: 'mortgage', date: '2028-05-01' }];
    const trip = GameTrip.build(view(runs, { events }), 'worst', { preview: true });
    assert.equal(trip.market, 'p50');
    assert.equal(trip.runIndex, 1);
    assert.equal(trip.years.length, 3);
    assert.deepEqual(plain(trip.ending), { kind: 'preview' });
    assert.deepEqual(trip.years.map((y) => y.returns), [null, null, null]);
    assert.deepEqual(signsByYear(trip), { 2027: [{ type: 'phase', key: 'goGo' }] });
});

test('a preview run that falls short inside its three years drives on to the signpost', () => {
    const income = { socialSecurityIncome: 42000, socialSecurityMonths: 12 };
    const run = carried(2, { failure: income, later: () => income, short: [{ year: 1, spent: 36000 }, { year: 2, spent: 36000 }] });
    const trip = GameTrip.build(view([run]), 'p50', { preview: true });
    assert.equal(trip.years.length, 3);
    assert.deepEqual(trip.years.map((y) => y.rough), [false, true, true]);
    assert.equal(trip.ending.kind, 'preview');
});

test('a preview meets the wall only when it stands inside the three years', () => {
    const nothing = (from) => Array.from({ length: 38 - from }, (_, i) => ({ year: from + i, spent: 0 }));
    const inside = GameTrip.build(view([carried(2, { short: nothing(1) })]), 'p50', { preview: true });
    assert.deepEqual(plain(inside.ending), { kind: 'wall', year: 2028, age: 59 });
    assert.equal(inside.years.length, 2);
    const past = GameTrip.build(view([carried(4, { short: nothing(3) })]), 'p50', { preview: true });
    assert.equal(past.ending.kind, 'preview');
    assert.equal(past.years.length, 3);
});

test('a plan of three years or fewer previews to its finish', () => {
    assert.equal(GameTrip.build(view([lasting(5e5, 3)]), 'p50', { preview: true }).ending.kind, 'finish');
});

// --- A given run (Play the game, #190) ---

test('tripOf on the picked run is build, for every market and the preview', () => {
    const income = { socialSecurityIncome: 42000, socialSecurityMonths: 12 };
    const runs = [
        carried(5), carried(9, { failure: income, later: () => income, short: [{ year: 8, spent: 36000 }] }),
        lasting(1e6), lasting(2e6), lasting(3e6), lasting(4e6), failing(20),
    ];
    const v = view(runs, { events: [{ kind: 'mortgage', date: '2028-05-01' }] });
    for (const market of GameTrip.MARKETS) {
        const run = GameTrip.pick(runs, market);
        assert.deepEqual(plain(GameTrip.tripOf(v, run, { market })), plain(GameTrip.build(v, market)), market);
    }
    const typical = GameTrip.pick(runs, 'p50');
    assert.deepEqual(plain(GameTrip.tripOf(v, typical, { preview: true, market: 'p50' })), plain(GameTrip.build(v, 'best', { preview: true })));
});

test('tripOf takes a run that is not among the results, and no run at all', () => {
    const v = view([lasting(1e6)]);
    const other = lasting(5e6);
    const trip = GameTrip.tripOf(v, other, { market: 'p10' });
    assert.equal(trip.market, 'p10');
    assert.equal(trip.runIndex, -1);
    assert.equal(trip.ending.balance, 5e6);
    assert.equal(GameTrip.tripOf(v, null), null);
});

// --- Today's dollars, the balance's direction and the speedometers' scales (Play the game, #197) ---

const inflated = (runs, factors, change = {}) => {
    const made = view(runs, change);
    made.output.inflationFactors = factors;
    return made;
};

test('a year\'s today\'s-dollars figures are its future dollars over its inflation factor', () => {
    const factors = Array.from({ length: 38 }, (_, i) => 1.025 ** (i + 1));
    const run = lasting(3e6, 38, (i) => ({ withdrawal: 120000 * factors[i] }));
    const trip = GameTrip.tripOf(inflated([run], factors), run);
    assert.equal(trip.startMonthly, 10000);
    trip.years.forEach((each, i) => {
        assert.equal(each.inflation, factors[i]);
        assert.ok(Math.abs(each.monthlyDesired - 10000 * factors[i]) < 1e-6);
        assert.ok(Math.abs(each.monthlyDesiredToday - 10000) < 1e-6);
        assert.ok(Math.abs(each.monthlySpentToday - 10000) < 1e-6);
    });
});

test('a short year\'s spending is in today\'s dollars too', () => {
    const factors = Array.from({ length: 38 }, () => 2);
    const run = carried(5, { short: [{ year: 4, spent: 60000 }] });
    const trip = GameTrip.tripOf(inflated([run], factors), run);
    assert.equal(trip.years[4].monthlySpent, 5000);
    assert.equal(trip.years[4].monthlySpentToday, 2500);
    assert.equal(trip.years[4].monthlyDesiredToday, 5000);
});

test('a result without inflation factors shows its future dollars as they are', () => {
    const run = lasting(3e6);
    const trip = GameTrip.tripOf(view([run]), run);
    assert.equal(trip.years[3].inflation, 1);
    assert.equal(trip.years[3].monthlyDesiredToday, trip.years[3].monthlyDesired);
});

test('the balance\'s direction: up, down, none when equal as shown, none in the first year', () => {
    const balances = [2e6, 2.1e6, 2.1e6 + 0.3, 1.9e6, 1.9e6];
    const run = lasting(1.9e6, 5, (i) => ({ balance: balances[i] }));
    const trip = GameTrip.tripOf(view([run]), run);
    assert.deepEqual(plain(trip.years.map((each) => each.balanceDirection)), [null, 'up', null, 'down', null]);
});

test('a run that drives on has directions in its later years', () => {
    const run = carried(3, { later: (i) => (i === 10 ? { balance: 500000 } : i === 11 ? { balance: 200000 } : {}) });
    const trip = GameTrip.tripOf(view([run]), run);
    assert.equal(trip.years[2].balanceDirection, 'down');
    assert.equal(trip.years[3].balanceDirection, null);
    assert.equal(trip.years[10].balanceDirection, 'up');
    assert.equal(trip.years[11].balanceDirection, 'down');
});

test('the scales: twice and four times the starting monthly spend', () => {
    const run = lasting(3e6);
    const trip = GameTrip.tripOf(view([run], { parameters: { withdrawal: 96000 } }), run);
    assert.deepEqual(plain(GameTrip.dials(trip)), { today: { max: 16000 }, future: { max: 32000 } });
});

test('a plan that starts at 0 gets scales from its largest planned month, in each dial\'s dollars', () => {
    const factors = Array.from({ length: 38 }, () => 2);
    const run = lasting(3e6, 38, (i) => ({ withdrawal: i < 5 ? 0 : 48000 }));
    const trip = GameTrip.tripOf(inflated([run], factors, { parameters: { withdrawal: 0 } }), run);
    assert.deepEqual(plain(GameTrip.dials(trip)), { today: { max: 2500 }, future: { max: 5000 } });
    const nothing = lasting(3e6, 38, () => ({ withdrawal: 0 }));
    assert.deepEqual(plain(GameTrip.dials(GameTrip.tripOf(view([nothing], { parameters: { withdrawal: 0 } }), nothing))), { today: { max: 1.25 }, future: { max: 1.25 } });
});

test('a maximum is written in thousands with K, one decimal unless whole', () => {
    assert.equal(GameTrip.maxLabel(16000), '16K');
    assert.equal(GameTrip.maxLabel(32000), '32K');
    assert.equal(GameTrip.maxLabel(13200), '13.2K');
    assert.equal(GameTrip.maxLabel(10000), '10K');
    assert.equal(GameTrip.maxLabel(1000), '1K');
    assert.equal(GameTrip.maxLabel(999.6), '1000');
    assert.equal(GameTrip.maxLabel(900), '900');
    assert.equal(GameTrip.maxLabel(0), '0');
});
