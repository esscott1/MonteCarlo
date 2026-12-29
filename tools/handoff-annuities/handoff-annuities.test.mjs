// Checks Optimize's hand-back of the scenario's annuity rows (wwwroot/handoff-annuities.js; run by ci.yml: node --test):
// which rows the Scenario runner keeps after Optimize, and the facts the note gives for each planned purchase it
// replaced (#151). The script has no DOM and no text, so it runs here as the page loads it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot', 'handoff-annuities.js');
const context = { window: {} };
vm.runInNewContext(readFileSync(script, 'utf8'), context);
const { kept } = context.window.HandoffAnnuities;
const plain = (value) => JSON.parse(JSON.stringify(value));

// The request's annuities as the runner sends them: each a planned purchase
const entered = [
    { monthlyAmount: 1_000, investment: 200_000, type: 'spia', paidWith: 'afterTax', purchaseDate: '2027-01-01' },
    { monthlyAmount: 2_600, investment: 400_000, type: 'spia', paidWith: 'taxDeferred', purchaseDate: '2030-01-01' },
    { monthlyAmount: 900, investment: 150_000, type: 'dia', paidWith: 'afterTax', purchaseDate: '2032-01-01' },
];

test('without replacedPurchases every row is kept and nothing is named', () => {
    assert.deepEqual(plain(kept(entered, { recommended: {} })), { keep: [0, 1, 2], replaced: [] });
    assert.deepEqual(plain(kept(entered, { replacedPurchases: [] })), { keep: [0, 1, 2], replaced: [] });
    assert.deepEqual(plain(kept([], {})), { keep: [], replaced: [] });
    assert.deepEqual(plain(kept(undefined, {})), { keep: [], replaced: [] });
});

test('the replaced rows are dropped, the others kept in order', () => {
    const optimum = { replacedPurchases: [{ annuityIndex: 2, spendIfKept: 1, spendIfReplaced: 2 }, { annuityIndex: 1, spendIfKept: 2, spendIfReplaced: 3 }] };
    assert.deepEqual(plain(kept(entered, optimum).keep), [0]);
    assert.deepEqual(plain(kept(entered, { replacedPurchases: [{ annuityIndex: 1 }] }).keep), [0, 2]);
});

test('each replaced row gives its number as entered, price, date and account, in the order decided', () => {
    const optimum = { replacedPurchases: [{ annuityIndex: 2, unbought: false, boughtInFullShare: 1 }, { annuityIndex: 1, unbought: false, boughtInFullShare: 0.9 }] };
    assert.deepEqual(plain(kept(entered, optimum).replaced), [
        { n: 3, price: 150_000, date: '2032-01-01', account: 'afterTax', unbought: false, boughtInFull: 1 },
        { n: 2, price: 400_000, date: '2030-01-01', account: 'taxDeferred', unbought: false, boughtInFull: 0.9 },
    ]);
});

test('a row replaced because it was rarely bought says so, with the share of markets that bought it in full', () => {
    const optimum = { replacedPurchases: [{ annuityIndex: 1, spendIfKept: 3, spendIfReplaced: 2, boughtInFullShare: 0.05, unbought: true }] };
    assert.deepEqual(plain(kept(entered, optimum).replaced), [
        { n: 2, price: 400_000, date: '2030-01-01', account: 'taxDeferred', unbought: true, boughtInFull: 0.05 },
    ]);
});

test('an index outside the rows entered is ignored', () => {
    assert.deepEqual(plain(kept(entered, { replacedPurchases: [{ annuityIndex: 5 }] })), { keep: [0, 1, 2], replaced: [] });
});
