// Checks the Scenario runner's results-table sort (wwwroot/run-sort.js; run by ci.yml: node --test): each column's key
// is the figure its cell shows, the order for every column both ways, ties in run order, failures and survivors, what a
// heading click does next, and the fewest moves that rearrange the table, keeping open runs in place where they can.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot', 'run-sort.js');
const context = { window: {} };
vm.runInNewContext(readFileSync(script, 'utf8'), context);
const { COLUMNS, key, order, next, moves } = context.window.RunSort;
const plain = (value) => JSON.parse(JSON.stringify(value));

// The page's own formatters, as app.js has them (formatCurrency's usdFormat, formatPercent without its "%")
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const percentText = (v) => (Number(v) * 100).toFixed(2);
const shown = (text) => Number(text.replace(/[^0-9.-]/g, ''));

// A run as /api/run reports it, with only what the sort reads
const run = (values = {}) => ({
    failed: false, failureYear: null, endingBalance: 1_000_000, lowestBalanceValue: 500_000, lowestBalanceYear: 2030,
    averageAnnualReturn: 0.05, averageTaxRate: 0.1, highestReturnValue: 0.2, highestReturnYear: 2031,
    lowestReturnValue: -0.1, lowestReturnYear: 2032, ...values,
});
const failedIn = (year, values = {}) => run({ failed: true, failureYear: year, endingBalance: 0, ...values });

const FIELD = {
    endingBalance: 'endingBalance', lowestBalance: 'lowestBalanceValue', avgReturn: 'averageAnnualReturn',
    avgTaxRate: 'averageTaxRate', highestReturn: 'highestReturnValue', lowestReturn: 'lowestReturnValue',
};
const AMOUNTS = ['endingBalance', 'lowestBalance'];
const RATES = ['avgReturn', 'avgTaxRate', 'highestReturn', 'lowestReturn'];

test('the columns are the eight headings, in the table\'s order', () => {
    assert.deepEqual(plain(COLUMNS), ['run', 'endingBalance', 'lowestBalance', 'avgReturn', 'avgTaxRate', 'highestReturn', 'lowestReturn', 'failureYear']);
});

test('the run column is the run number', () => {
    assert.equal(key(run(), 0, 'run'), 1);
    assert.equal(key(run(), 41, 'run'), 42);
});

test('amounts are whole dollars and rates a percent to two decimals', () => {
    const r = run({ endingBalance: 9_500.4, lowestBalanceValue: 1_234.6, averageAnnualReturn: 0.054321, averageTaxRate: 0.12,
        highestReturnValue: 0.31, lowestReturnValue: -0.021 });
    assert.equal(key(r, 0, 'endingBalance'), 9_500);
    assert.equal(key(r, 0, 'lowestBalance'), 1_235);
    assert.equal(key(r, 0, 'avgReturn'), 5.43);
    assert.equal(key(r, 0, 'avgTaxRate'), 12);
    assert.equal(key(r, 0, 'highestReturn'), 31);
    assert.equal(key(r, 0, 'lowestReturn'), -2.1);
});

test('Lowest Balance and Highest/Lowest Return are keyed by the figure, whatever its year', () => {
    const early = run({ lowestBalanceValue: 900, lowestBalanceYear: 2027, highestReturnValue: 0.1, highestReturnYear: 2027, lowestReturnValue: -0.3, lowestReturnYear: 2027 });
    const late = run({ lowestBalanceValue: 100, lowestBalanceYear: 2050, highestReturnValue: 0.4, highestReturnYear: 2050, lowestReturnValue: -0.1, lowestReturnYear: 2050 });
    assert.deepEqual(plain(order([early, late], { column: 'lowestBalance', direction: 'ascending' })), [1, 0]);
    assert.deepEqual(plain(order([early, late], { column: 'highestReturn', direction: 'ascending' })), [0, 1]);
    assert.deepEqual(plain(order([early, late], { column: 'lowestReturn', direction: 'ascending' })), [0, 1]);
});

test('a failed run is keyed by its failure year, a survivor after every failure', () => {
    assert.equal(key(failedIn(2041), 0, 'failureYear'), 2041);
    assert.equal(key(run(), 0, 'failureYear'), Infinity);
});

test('a figure reading "-$0" or "-0.00%" sits just below one reading "$0" or "0.00%", and equal texts are equal', () => {
    const minusHalfDollar = key(run({ endingBalance: -0.3 }), 0, 'endingBalance');
    const minusZero = key(run({ endingBalance: -0 }), 0, 'endingBalance');
    const zero = key(run({ endingBalance: 0 }), 0, 'endingBalance');
    const plusHalfDollar = key(run({ endingBalance: 0.3 }), 0, 'endingBalance');
    assert.equal(usdFormat.format(-0), '-$0');
    assert.equal(minusHalfDollar, minusZero);
    assert.equal(zero, plusHalfDollar);
    assert.ok(minusZero < zero);
    assert.ok(minusZero > key(run({ endingBalance: -1 }), 0, 'endingBalance'));

    const minusZeroRate = key(run({ averageAnnualReturn: -0.00001 }), 0, 'avgReturn');
    assert.equal(percentText(-0.00001), '-0.00');
    assert.ok(minusZeroRate < key(run({ averageAnnualReturn: 0 }), 0, 'avgReturn'));
    assert.equal(minusZeroRate, key(run({ averageAnnualReturn: -0.00004 }), 0, 'avgReturn'));
    assert.ok(minusZeroRate > key(run({ averageAnnualReturn: -0.0001 }), 0, 'avgReturn'));
});

test('an unknown column throws', () => {
    assert.throws(() => key(run(), 0, 'nope'), /Unknown column/);
    assert.throws(() => order([run()], { column: 'nope', direction: 'ascending' }), /Unknown column/);
});

test('each amount and rate key is the number the page\'s formatter prints, on rounding edges', () => {
    const amounts = [2.5, -2.5, -0.5, 1_234_567.5, 0.49999, 2.4999999, -0.3, -0, 0, 1_000_000, -1_234.4999];
    for (const column of AMOUNTS) {
        for (const v of amounts) {
            const text = usdFormat.format(v);
            const k = key(run({ [FIELD[column]]: v }), 0, column);
            if (/^-\$0$/.test(text)) assert.ok(k < 0 && k > -1, `${column} ${v}: ${text} reads just below 0`);
            else assert.equal(k, shown(text), `${column} ${v}: ${text}`);
        }
    }
    const rates = [0.012345, 0.125, -0.125, 0.0000499, 0.005, -0.005, 1.5, -0.3, -0.00001, -0, 0];
    for (const column of RATES) {
        for (const v of rates) {
            const text = percentText(v);
            const k = key(run({ [FIELD[column]]: v }), 0, column);
            if (/^-0\.00$/.test(text)) assert.ok(k < 0 && k > -0.01, `${column} ${v}: ${text} reads just below 0`);
            else assert.equal(k, shown(text), `${column} ${v}: ${text}`);
        }
    }
});

test('no sort is run order, as a new array', () => {
    const runs = [run(), run(), run()];
    const result = order(runs);
    assert.deepEqual(plain(result), [0, 1, 2]);
    assert.deepEqual(plain(order(runs, null)), [0, 1, 2]);
    assert.notEqual(order(runs), order(runs));
});

// Four runs whose values differ in every column; run 2 (index 1) fails first, run 4 (index 3) later, the rest survive
const four = [
    run({ endingBalance: 10_200, lowestBalanceValue: 3_000, averageAnnualReturn: 0.005, averageTaxRate: 0.08, highestReturnValue: 0.25, lowestReturnValue: -0.12 }),
    failedIn(2035, { lowestBalanceValue: -500, averageAnnualReturn: -0.021, averageTaxRate: 0.15, highestReturnValue: 0.18, lowestReturnValue: -0.3 }),
    run({ endingBalance: 9_500, lowestBalanceValue: 2_000, averageAnnualReturn: 0.07, averageTaxRate: 0.11, highestReturnValue: 0.33, lowestReturnValue: -0.05 }),
    failedIn(2049, { endingBalance: -40, lowestBalanceValue: -40, averageAnnualReturn: 0.01, averageTaxRate: 0.05, highestReturnValue: 0.21, lowestReturnValue: -0.2 }),
];
const ASCENDING = {
    run: [0, 1, 2, 3],
    endingBalance: [3, 1, 2, 0],      // -$40 < $0 < $9,500 < $10,200
    lowestBalance: [1, 3, 2, 0],      // -$500 < -$40 < $2,000 < $3,000
    avgReturn: [1, 0, 3, 2],          // -2.10% < 0.50% < 1.00% < 7.00%
    avgTaxRate: [3, 0, 2, 1],
    highestReturn: [1, 3, 0, 2],
    lowestReturn: [1, 3, 0, 2],
    failureYear: [1, 3, 0, 2],        // 2035, 2049, then the survivors in run order
};
const DESCENDING = {
    run: [3, 2, 1, 0],
    endingBalance: [0, 2, 1, 3],
    lowestBalance: [0, 2, 3, 1],
    avgReturn: [2, 3, 0, 1],
    avgTaxRate: [1, 2, 0, 3],
    highestReturn: [2, 0, 3, 1],
    lowestReturn: [2, 0, 3, 1],
    failureYear: [0, 2, 3, 1],        // the survivors in run order, then 2049, 2035
};

for (const column of ['run', 'endingBalance', 'lowestBalance', 'avgReturn', 'avgTaxRate', 'highestReturn', 'lowestReturn', 'failureYear']) {
    test(`${column} ascending and descending`, () => {
        assert.deepEqual(plain(order(four, { column, direction: 'ascending' })), ASCENDING[column]);
        assert.deepEqual(plain(order(four, { column, direction: 'descending' })), DESCENDING[column]);
    });
}

test('$9,500 sorts before $10,200 and -2.10% before 0.50%', () => {
    const runs = [run({ endingBalance: 10_200, averageAnnualReturn: 0.005 }), run({ endingBalance: 9_500, averageAnnualReturn: -0.021 })];
    assert.deepEqual(plain(order(runs, { column: 'endingBalance', direction: 'ascending' })), [1, 0]);
    assert.deepEqual(plain(order(runs, { column: 'avgReturn', direction: 'ascending' })), [1, 0]);
});

test('values differing only below the shown precision are a tie, kept in run order both ways', () => {
    const amounts = [run({ endingBalance: 1_000.4 }), run({ endingBalance: 999.6 }), run({ endingBalance: 1_000.2 })];
    assert.deepEqual(plain(order(amounts, { column: 'endingBalance', direction: 'ascending' })), [0, 1, 2]);
    assert.deepEqual(plain(order(amounts, { column: 'endingBalance', direction: 'descending' })), [0, 1, 2]);
    const rates = [run({ averageTaxRate: 0.123449 }), run({ averageTaxRate: 0.12341 }), run({ averageTaxRate: 0.1234 })];
    assert.deepEqual(plain(order(rates, { column: 'avgTaxRate', direction: 'ascending' })), [0, 1, 2]);
    assert.deepEqual(plain(order(rates, { column: 'avgTaxRate', direction: 'descending' })), [0, 1, 2]);
});

test('ties keep run order in both directions, so descending is not ascending reversed', () => {
    const runs = [run({ endingBalance: 5 }), run({ endingBalance: 1 }), run({ endingBalance: 5 }), run({ endingBalance: 1 })];
    const ascending = plain(order(runs, { column: 'endingBalance', direction: 'ascending' }));
    const descending = plain(order(runs, { column: 'endingBalance', direction: 'descending' }));
    assert.deepEqual(ascending, [1, 3, 0, 2]);
    assert.deepEqual(descending, [0, 2, 1, 3]);
    assert.notDeepEqual(descending, [...ascending].reverse());
});

test('one run, all survived and all failed in the same year', () => {
    assert.deepEqual(plain(order([run()], { column: 'endingBalance', direction: 'descending' })), [0]);
    const survived = [run(), run(), run()];
    assert.deepEqual(plain(order(survived, { column: 'failureYear', direction: 'ascending' })), [0, 1, 2]);
    assert.deepEqual(plain(order(survived, { column: 'failureYear', direction: 'descending' })), [0, 1, 2]);
    const failed = [failedIn(2040), failedIn(2040), failedIn(2040)];
    assert.deepEqual(plain(order(failed, { column: 'failureYear', direction: 'ascending' })), [0, 1, 2]);
    assert.deepEqual(plain(order(failed, { column: 'failureYear', direction: 'descending' })), [0, 1, 2]);
});

test('a negative ending balance sorts below $0', () => {
    const runs = [run({ endingBalance: 0 }), run({ endingBalance: -1_250 }), run({ endingBalance: 300 })];
    assert.deepEqual(plain(order(runs, { column: 'endingBalance', direction: 'ascending' })), [1, 0, 2]);
});

test('order doesn\'t change the runs it\'s given', () => {
    const runs = [run({ endingBalance: 3 }), run({ endingBalance: 1 }), run({ endingBalance: 2 })];
    const before = JSON.stringify(runs);
    order(runs, { column: 'endingBalance', direction: 'ascending' });
    assert.equal(JSON.stringify(runs), before);
});

test('next: a first click sorts ascending, the same heading toggles, another heading starts ascending', () => {
    assert.deepEqual(plain(next(undefined, 'avgReturn')), { column: 'avgReturn', direction: 'ascending' });
    assert.deepEqual(plain(next(null, 'run')), { column: 'run', direction: 'ascending' });
    assert.deepEqual(plain(next({ column: 'avgReturn', direction: 'ascending' }, 'avgReturn')), { column: 'avgReturn', direction: 'descending' });
    assert.deepEqual(plain(next({ column: 'avgReturn', direction: 'descending' }, 'avgReturn')), { column: 'avgReturn', direction: 'ascending' });
    assert.deepEqual(plain(next({ column: 'avgReturn', direction: 'descending' }, 'failureYear')), { column: 'failureYear', direction: 'ascending' });
    assert.deepEqual(plain(next({ column: 'avgReturn', direction: 'ascending' }, 'failureYear')), { column: 'failureYear', direction: 'ascending' });
});

// Applies moves() the way app.js does (insertBefore), on an array
function rearrange(current, ops) {
    const rows = [...current];
    for (const [run, before] of ops) {
        rows.splice(rows.indexOf(run), 1);
        rows.splice(before === null ? rows.length : rows.indexOf(before), 0, run);
    }
    return rows;
}
const none = () => false;

test('moves rearranges the table into the target order', () => {
    const cases = [
        [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0]],
        [[0, 1, 2, 3, 4], [2, 0, 4, 1, 3]],
        [[3, 1, 4, 0, 2], [0, 1, 2, 3, 4]],
        [[0], [0]],
        [[], []],
    ];
    for (const [current, target] of cases) {
        for (const open of [none, (run) => run % 2 === 0, () => true]) {
            assert.deepEqual(rearrange(current, plain(moves(current, target, open))), target, `${current} -> ${target}`);
        }
    }
    // 99 runs in many orders, as the page has them
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let trial = 0; trial < 50; trial++) {
        const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
        const current = shuffle([...Array(99).keys()]);
        const target = shuffle([...Array(99).keys()]);
        const openRuns = new Set(shuffle([...Array(99).keys()]).slice(0, 5));
        assert.deepEqual(rearrange(current, plain(moves(current, target, (run) => openRuns.has(run)))), target);
    }
});

test('moves leaves a table already in order alone, and moves the fewest runs', () => {
    assert.deepEqual(plain(moves([0, 1, 2, 3], [0, 1, 2, 3], none)), []);
    // Only run 3 is out of place
    assert.deepEqual(plain(moves([3, 0, 1, 2], [0, 1, 2, 3], none)), [[3, null]]);
    // A reversal keeps one run in place
    assert.equal(moves([0, 1, 2, 3, 4], [4, 3, 2, 1, 0], none).length, 4);
});

test('moves keeps open runs in place where their order among themselves allows', () => {
    const current = [0, 1, 2, 3, 4, 5, 6, 7];
    const target = [7, 6, 1, 5, 4, 3, 2, 0];
    // Runs 1 and 5 keep their order, so both stay, though more closed runs could have stayed otherwise
    const open = (run) => run === 1 || run === 5;
    const moved = plain(moves(current, target, open)).map(([run]) => run);
    assert.ok(!moved.includes(1) && !moved.includes(5), `moved ${moved}`);
    // In a reversal only one of them can stay
    const reversed = plain(moves(current, [...current].reverse(), open)).map(([run]) => run);
    assert.equal(reversed.filter((run) => run === 1 || run === 5).length, 1);
});
