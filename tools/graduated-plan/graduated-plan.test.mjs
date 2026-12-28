// Checks the Optimal page's withdrawal-change arithmetic (wwwroot/graduated-plan.js; run by ci.yml: node --test): changes
// build on each other in year order, each year's amount is the start plus the changes so far and never below $0, the
// first year that would go below is named, and the hand-off's totals are whole dollars a month, times 12.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot', 'graduated-plan.js');
const context = { window: {} };
vm.runInNewContext(readFileSync(script, 'utf8'), context);
const { running, amounts, totals } = context.window.GraduatedPlan;
const plain = (value) => JSON.parse(JSON.stringify(value));

// Out of order on purpose: Medicare at 65, the mortgage paid off, then a cost
const CHANGES = [{ year: 18, monthly: -1000 }, { year: 8, monthly: -1000 }, { year: 23, monthly: 1500 }];

test('running: sorted by year, each change built on the ones before', () => {
    assert.deepEqual(plain(running(CHANGES)), [{ year: 8, running: -1000 }, { year: 18, running: -2000 }, { year: 23, running: -500 }]);
});

test('amounts: the start plus the changes so far', () => {
    assert.deepEqual(plain(amounts(8800, CHANGES)), {
        rows: [{ year: 8, monthly: 7800 }, { year: 18, monthly: 6800 }, { year: 23, monthly: 8300 }],
        firstZeroYear: null,
    });
});

test('amounts: never below $0, naming the first year the changes add up to more than the start', () => {
    assert.deepEqual(plain(amounts(4000, [{ year: 5, monthly: -5000 }, { year: 9, monthly: 500 }, { year: 12, monthly: 2000 }])), {
        rows: [{ year: 5, monthly: 0 }, { year: 9, monthly: 0 }, { year: 12, monthly: 1500 }],
        firstZeroYear: 5,
    });
    // Exactly the start is $0, not below it
    assert.equal(amounts(4000, [{ year: 5, monthly: -4000 }]).firstZeroYear, null);
});

test('totals: the runner\'s rows, whole dollars a month times 12', () => {
    assert.deepEqual(plain(totals(8800, CHANGES)), [{ year: 8, amount: 93600 }, { year: 18, amount: 81600 }, { year: 23, amount: 99600 }]);
    assert.deepEqual(plain(amounts(8800, [{ year: 8, monthly: -1000.4 }]).rows), [{ year: 8, monthly: 7799.6 }]);
    assert.deepEqual(plain(totals(8800, [{ year: 8, monthly: -1000.4 }])), [{ year: 8, amount: 93600 }]);
    assert.deepEqual(plain(totals(4000, [{ year: 5, monthly: -5000 }])), [{ year: 5, amount: 0 }]);
});

test('no changes: nothing', () => {
    assert.deepEqual(plain(running([])), []);
    assert.deepEqual(plain(amounts(8800, [])), { rows: [], firstZeroYear: null });
    assert.deepEqual(plain(totals(8800, [])), []);
});
