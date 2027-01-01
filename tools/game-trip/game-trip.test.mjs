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
    calendarYear, ageInYear: calendarYear - 1969 - 0.5, yearFraction: 1, withdrawal: 120000, irmaaSurcharge: 0, balance: 2e6,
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
    assert.equal(weak.ending.kind, 'shortfall');
    assert.equal(weak.ending.year, facts.lowerShortYear);
    assert.equal(weak.ending.short, facts.lowerShort);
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
    assert.equal(first.age, 57);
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

test('each source that recharges the gauge is named', () => {
    const sources = [
        {}, { socialSecurityIncome: 30000 }, { annuityIncome: 12000 }, { wageIncome: 90000 }, { moneyArrivedAfterTax: 1e6 },
        { moneyArrivedTaxDeferred: 5e5 }, { socialSecurityIncome: 1, annuityIncome: 1, wageIncome: 1, moneyArrivedAfterTax: 1 },
    ];
    const trip = GameTrip.build(view([lasting(1, sources.length, (i) => sources[i])]), 'p50');
    assert.deepEqual(plain(trip.years.map((y) => y.recharge)), [
        [], ['socialSecurity'], ['annuity'], ['pay'], ['moneyArriving'], ['moneyArriving'],
        ['socialSecurity', 'annuity', 'pay', 'moneyArriving'],
    ]);
});

// --- A shortfall ---

test('a run that falls short ends in that year, rough, with the year table\'s shortfall', () => {
    const run = failing(14, { socialSecurityIncome: 36000, socialSecurityTax: 6000 });
    const trip = GameTrip.build(view([run]), 'p50');
    const s = RunStory.yearShortfall(run.years[13]);
    assert.equal(trip.years.length, 14);
    const last = trip.years[13];
    assert.equal(last.rough, true);
    assert.equal(trip.years[12].rough, false);
    assert.equal(last.desired, 120000);
    assert.equal(last.spent, 120000 - s.short);
    assert.equal(last.spent, 30000);
    assert.equal(last.monthlySpent, 2500);
    assert.deepEqual(plain(trip.ending), {
        kind: 'shortfall', year: 2040, age: 70, short: 90000, share: 0.75, stillReceived: 30000, locked: false,
    });
});

test('a shortfall in the first year is a one-year trip', () => {
    const trip = GameTrip.build(view([failing(1)]), 'p50');
    assert.equal(trip.years.length, 1);
    assert.equal(trip.years[0].rough, true);
    assert.equal(trip.years[0].spent, 0);
    assert.equal(trip.ending.kind, 'shortfall');
    assert.equal(trip.ending.stillReceived, 0);
});

test('money locked before 59 and a half is said so', () => {
    const locked = GameTrip.build(view([failing(2, { balance: 900000, ageEligible: false })]), 'p50');
    assert.equal(locked.ending.locked, true);
    assert.equal(locked.years[1].charge, 0.45);
    assert.equal(GameTrip.build(view([failing(2, { balance: 0, ageEligible: false })]), 'p50').ending.locked, false);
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

test('a run that ends before a phase or event has no sign for it', () => {
    const trip = GameTrip.build(view([failing(6)], { events: [{ kind: 'mortgage', date: '2036-05-01' }] }), 'p50');
    assert.deepEqual(signsByYear(trip), { 2027: [{ type: 'phase', key: 'goGo' }] });
});

// --- The preview ---

test('the preview is three years of the 50th percentile, without returns or event signs', () => {
    assert.equal(GameTrip.PREVIEW_YEARS, 3);
    const runs = [failing(5), lasting(1e6), lasting(2e6)];
    const events = [{ kind: 'mortgage', date: '2028-05-01' }];
    const trip = GameTrip.build(view(runs, { events }), 'worst', { preview: true });
    assert.equal(trip.market, 'p50');
    assert.equal(trip.runIndex, 1);
    assert.equal(trip.years.length, 3);
    assert.deepEqual(plain(trip.ending), { kind: 'preview' });
    assert.deepEqual(trip.years.map((y) => y.returns), [null, null, null]);
    assert.deepEqual(signsByYear(trip), { 2027: [{ type: 'phase', key: 'goGo' }] });
});

test('a preview run that falls short within three years ends there', () => {
    const trip = GameTrip.build(view([failing(2)]), 'p50', { preview: true });
    assert.equal(trip.years.length, 2);
    assert.equal(trip.ending.kind, 'shortfall');
    // Falling short in the fourth year is past the preview
    assert.equal(GameTrip.build(view([failing(4)]), 'p50', { preview: true }).ending.kind, 'preview');
});

test('a plan of three years or fewer previews to its finish', () => {
    assert.equal(GameTrip.build(view([lasting(5e5, 3)]), 'p50', { preview: true }).ending.kind, 'finish');
});
