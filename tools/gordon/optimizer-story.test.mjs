// Checks the Optimizer's digest for Gordon (wwwroot/optimizer-story.js; run by ci.yml: node --test): the card's figures
// per month, a purchase at retirement and with money arriving, ages not weighed while a job pays, the Free teaser, and
// errors in the page's words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const wwwroot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot');
const context = { window: {}, I18n: { translateServerMessage: (m) => `[${m}]` } };
vm.runInNewContext(readFileSync(join(wwwroot, 'optimizer-story.js'), 'utf8'), context);
const { facts } = context.window.OptimizerStory;
const plain = (value) => JSON.parse(JSON.stringify(value));

const age = (a, spend, extra = {}) => ({
    age: a, startDate: `${1969 + a}-07-07`, monthlyBenefit: 2000 + (a - 62) * 150, totalSocialSecurity: 600000 + a * 1000,
    spendAt85: spend - 1200, spendAtMidpoint: spend, spendAt80: spend + 1200,
    withdrawalStrategy: 'TaxOptimized', rothConversionTarget: 'Bracket12', ...extra,
});

function stream(optimum) {
    return { kind: 'stream', start: { paths: 500, totalSteps: 9, benefitByAge: [] }, progress: { completed: 9, total: 9 }, optimum, teaser: null, done: true, stopped: false };
}

test('a recommendation without a purchase, per month as the card shows it', () => {
    const recommended = age(67, 102_000);
    const result = plain(facts(stream({
        recommended, verifiedSurvivalRate: 0.826, claimingAges: [age(62, 96_000), recommended, age(70, 100_800)], notWeighed: [], arrivalPurchases: [],
    })));

    assert.deepEqual(result, {
        ok: true,
        markets: 500,
        monthlySpend: 8500,
        monthlySpendRange: { at85: 8400, at80: 8600 },
        verifiedSurvivalRate: 0.826,
        inTargetRange: true,
        socialSecurity: { age: 67, startDate: '2036-07-07', monthly: 2750, totalReceived: 667000 },
        withdrawalOrder: 'TaxOptimized',
        rothConversionLine: 'Bracket12',
        annuityPurchase: null,
        annuityPurchaseWeighed: false,
        arrivalPurchases: [],
        claimingAges: [
            { age: 62, startDate: '2031-07-07', monthlyBenefit: 2000, monthlySpend: 8000 },
            { age: 67, startDate: '2036-07-07', monthlyBenefit: 2750, monthlySpend: 8500 },
            { age: 70, startDate: '2039-07-07', monthlyBenefit: 3200, monthlySpend: 8400 },
        ],
        notWeighed: [],
    });
});

test('purchases at retirement and with money arriving, and ages not weighed while a job pays', () => {
    const recommended = age(67, 106_800);
    const result = plain(facts(stream({
        recommended,
        verifiedSurvivalRate: 0.79,
        claimingAges: [recommended],
        notWeighed: [{ age: 62, startDate: '2031-07-07', monthlyBenefit: 2000 }],
        purchase: {
            amount: 900000, monthlyPayment: 5600, rateAsOf: '2026-12-14', spendWithout: 98_400, spendWith: 106_800, annualIncrease: 0.02,
            source: { funding: 'AfterTax', brokerageSaleTax: 46700 },
        },
        arrivalPurchases: [{
            amount: 500000, monthlyPayment: 3500, rateAsOf: '2026-12-14', spendWithout: 104_400, spendWith: 106_800, annualIncrease: 0,
            source: { funding: 'AfterTax', brokerageSaleTax: 0 }, purchaseDate: '2037-01-01', arrivalIndex: 0,
        }],
    })));

    assert.equal(result.inTargetRange, false);
    assert.deepEqual(result.annuityPurchase, {
        amount: 900000, monthlyPayment: 5600, funding: 'AfterTax', costOfLivingIncrease: true,
        monthlySpendWithout: 8200, monthlySpendWith: 8900, monthlySpendAdded: 700, rateAsOf: '2026-12-14', brokerageSaleTax: 46700,
    });
    assert.deepEqual(result.arrivalPurchases, [{
        amount: 500000, monthlyPayment: 3500, funding: 'AfterTax', costOfLivingIncrease: false,
        monthlySpendWithout: 8700, monthlySpendWith: 8900, monthlySpendAdded: 200, rateAsOf: '2026-12-14', purchaseDate: '2037-01-01', moneyArrivingRow: 1,
    }]);
    assert.deepEqual(result.notWeighed, [{ age: 62, startDate: '2031-07-07', reason: 'before 67 while still working' }]);
});

test('a purchase weighed but not bought says so', () => {
    const recommended = age(67, 102_000);
    const result = facts(stream({
        recommended, verifiedSurvivalRate: 0.82, claimingAges: [recommended],
        purchase: { amount: 0, monthlyPayment: 0, rateAsOf: '2026-12-14', spendWithout: 102_000, spendWith: 102_000, amountsConsidered: 10 },
    }));

    assert.equal(result.annuityPurchase, null);
    assert.equal(result.annuityPurchaseWeighed, true);
});

test('the teaser, errors and a stopped search', () => {
    assert.deepEqual(plain(facts({ ...stream(null), teaser: { monthlyLow: 8000, monthlyHigh: 8500, annuityGainMonthly: 300 } })),
        { ok: true, teaser: true, monthlyLow: 8000, monthlyHigh: 8500, annuityGainMonthly: 300 });
    assert.deepEqual(plain(facts({ kind: 'errors', errors: { birthdate: ['Birthdate is required.'] } })), { ok: false, message: '[Birthdate is required.]' });
    assert.deepEqual(plain(facts({ ...stream(null), stopped: true })), { ok: false, message: 'The search stopped before it finished.' });
    assert.deepEqual(plain(facts(null)), { ok: false, message: null });
});
