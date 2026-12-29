// Checks the arithmetic of an annuity row's monthly payment (wwwroot/annuity-payment.js; run by ci.yml: node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot', 'annuity-payment.js');
const context = { window: {} };
vm.runInNewContext(readFileSync(script, 'utf8'), context);
const { COLA_FACTOR, age, waitMonths, monthly, matches } = context.window.AnnuityPayment;

test('the payment is the rate times the price, in whole dollars', () => {
    assert.equal(monthly(655, 400_000, false), 2620);
    assert.equal(monthly(655, 200_000, false), 1310);
    assert.equal(monthly(631.4, 900_000, false), 5683);
});

test('a COLA starts 10% lower, rounded once', () => {
    assert.equal(COLA_FACTOR, 0.9);
    assert.equal(monthly(655, 400_000, true), 2358);
    // 1,000.5 level: rounding first would give 1,001 * 0.9 = 900.9 -> 901
    assert.equal(monthly(1000.5, 100_000, true), 900);
});

test('no payment without a rate and a price above 0', () => {
    for (const nothing of [0, -1, NaN, null, undefined]) {
        assert.equal(monthly(655, nothing, false), null);
        assert.equal(monthly(nothing, 400_000, false), null);
    }
});

test('the age counts days as the Optimizer does, within what the service takes', () => {
    assert.ok(Math.abs(age('1969-07-07', '2030-01-01') - 60.4873) < 0.0001);
    // A day apart stays apart at the 4 decimals sent
    assert.notEqual(age('1969-07-07', '2030-01-01').toFixed(4), age('1969-07-07', '2030-01-02').toFixed(4));
    assert.equal(age('1969-07-07', '1960-01-01'), 0);
    assert.equal(age('1969-07-07', '2150-01-01'), 120);
});

test('the wait is whole months, 0 to 24', () => {
    assert.equal(waitMonths('2027-01-01', '2027-01-02'), 0);
    assert.equal(waitMonths('2027-01-15', '2027-02-14'), 0);
    assert.equal(waitMonths('2027-01-15', '2027-02-15'), 1);
    assert.equal(waitMonths('2027-01-31', '2027-02-28'), 0);
    assert.equal(waitMonths('2027-11-01', '2028-02-01'), 3);
    assert.equal(waitMonths('2027-01-01', '2029-01-01'), 24);
    assert.equal(waitMonths('2027-01-01', '2035-01-01'), 24);
    assert.equal(waitMonths('2027-01-01', '2026-01-01'), 0);
});

test('payments a dollar apart are the same, further apart are not', () => {
    assert.ok(matches(2620, 2620.4));
    assert.ok(matches(2620, 2621));
    assert.ok(!matches(2620, 2622));
    assert.ok(!matches(2620, NaN));
    assert.ok(!matches(null, undefined));
});
