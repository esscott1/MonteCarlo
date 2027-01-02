// drive-decisions.js (Play the game, #190): the decisions list, the market of a run and what a year offers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../../MonteCarloSimulation.Web/wwwroot/drive-decisions.js', import.meta.url), 'utf8');
const context = { window: {} };
vm.runInNewContext(source, context);
const { DriveDecisions } = context.window;
const plain = (value) => JSON.parse(JSON.stringify(value));

test('the step is $100 a month', () => {
    assert.equal(DriveDecisions.STEP, 100);
});

test('a market is the run\'s years then its later years, with the pair the engine picked', () => {
    const run = {
        years: [{ rateOfReturn: 0.07, stockReturn: 0.1, bondReturn: 0.03, cashReturn: 0.02 }, { rateOfReturn: -0.12, stockReturn: -0.2, bondReturn: 0.01, cashReturn: 0.02 }],
        laterYears: [{ rateOfReturn: 0.05, stockReturn: 0.06, bondReturn: 0.04, cashReturn: 0.03 }],
    };
    const path = DriveDecisions.pathOf(run, { withdrawalStrategy: 'TaxOptimized', rothConversionTarget: 'Bracket22' });
    assert.deepEqual(plain(path), {
        withdrawalStrategy: 'TaxOptimized', rothConversionTarget: 'Bracket22',
        years: [{ rate: 0.07, stock: 0.1, bond: 0.03, cash: 0.02 }, { rate: -0.12, stock: -0.2, bond: 0.01, cash: 0.02 }, { rate: 0.05, stock: 0.06, bond: 0.04, cash: 0.03 }],
    });
});

test('a run without class returns gives rates alone, and one that lasted has no later years', () => {
    const path = DriveDecisions.pathOf({ years: [{ rateOfReturn: 0.07 }, { rateOfReturn: 0.01, stockReturn: null, bondReturn: null, cashReturn: null }] },
        { withdrawalStrategy: 'ProRata', rothConversionTarget: 'None' });
    assert.deepEqual(plain(path.years), [{ rate: 0.07 }, { rate: 0.01 }]);
});

test('a year\'s spend changes add up to one decision, and cancel out to none', () => {
    const decisions = DriveDecisions.create();
    assert.equal(decisions.add({ year: 2030, kind: 'spend', monthlyChange: -100, name: 'Road' }), true);
    assert.equal(decisions.add({ year: 2030, kind: 'spend', monthlyChange: -100, name: 'Road' }), true);
    assert.deepEqual(plain(decisions.all()), [{ year: 2030, kind: 'spend', monthlyChange: -200, name: 'Road' }]);
    assert.equal(decisions.spendIn(2030), -200);
    assert.equal(decisions.spendIn(2031), 0);

    decisions.add({ year: 2032, kind: 'spend', monthlyChange: 300 });
    assert.equal(decisions.spendChange(), 100);
    assert.equal(decisions.count, 2);

    decisions.add({ year: 2032, kind: 'spend', monthlyChange: -300 });
    assert.equal(decisions.count, 1);
    assert.equal(decisions.lastYear(), 2030);
});

test('decisions are made in year order: an earlier year is only re-watched', () => {
    const decisions = DriveDecisions.create();
    assert.equal(decisions.open(2027), true);
    decisions.add({ year: 2031, kind: 'claim' });
    assert.equal(decisions.open(2030), false);
    assert.equal(decisions.open(2031), true);
    assert.equal(decisions.add({ year: 2030, kind: 'spend', monthlyChange: -100 }), false);
    assert.equal(decisions.add({ year: 2031, kind: 'spend', monthlyChange: -100 }), true);
    assert.equal(decisions.count, 2);
});

test('one work decision and one claim a year; an annuity may be bought again', () => {
    const decisions = DriveDecisions.create();
    assert.equal(decisions.add({ year: 2030, kind: 'stopWork' }), true);
    assert.equal(decisions.add({ year: 2030, kind: 'keepWorking' }), false);
    assert.equal(decisions.add({ year: 2030, kind: 'claim' }), true);
    assert.equal(decisions.add({ year: 2030, kind: 'claim' }), false);
    assert.equal(decisions.add({ year: 2030, kind: 'annuity', amount: 100000, paidWith: 'taxDeferred', cola: false }), true);
    assert.equal(decisions.add({ year: 2030, kind: 'annuity', amount: 50000, paidWith: 'afterTax', cola: true }), true);
    assert.equal(decisions.add({ year: 2031, kind: 'returnToWork' }), true);
    assert.deepEqual(plain(decisions.all().map((each) => each.kind)), ['stopWork', 'claim', 'annuity', 'annuity', 'returnToWork']);
});

test('the list is handed out as copies, restored from one, and cleared', () => {
    const decisions = DriveDecisions.create();
    decisions.add({ year: 2030, kind: 'spend', monthlyChange: -100 });
    const saved = decisions.all();
    saved[0].monthlyChange = 999;
    assert.equal(decisions.spendIn(2030), -100);

    decisions.add({ year: 2031, kind: 'claim' });
    decisions.restore([{ year: 2030, kind: 'spend', monthlyChange: -100 }]);
    assert.equal(decisions.count, 1);
    decisions.clear();
    assert.equal(decisions.count, 0);
    assert.equal(decisions.lastYear(), null);
    assert.equal(decisions.open(2027), true);
});

test('the request body and a year\'s offer', () => {
    const body = DriveDecisions.body({ years: 30 }, { years: [] }, [{ year: 2030, kind: 'claim' }]);
    assert.deepEqual(plain(body), { plan: { years: 30 }, market: { years: [] }, decisions: [{ year: 2030, kind: 'claim' }] });

    const answer = { offers: [{ year: 2030, spend: true, work: null, claim: null, annuity: null }, { year: 2031, spend: true, work: { kind: 'stopWork', lastDay: '2033-06-30' }, claim: null, annuity: null }] };
    assert.equal(DriveDecisions.offerIn(answer, 2031).work.kind, 'stopWork');
    assert.equal(DriveDecisions.offerIn(answer, 2029), null);
    assert.equal(DriveDecisions.offerIn(null, 2030), null);
});

test('the spend between minus and plus is the year\'s own, its events included, plus what was decided in it', () => {
    assert.equal(DriveDecisions.plannedMonthly({ monthlyDesiredToday: 4350 }, 0), 4350);
    assert.equal(DriveDecisions.plannedMonthly({ monthlyDesiredToday: 4350 }, -100), 4250);
    // Events that already take everything off: never below 0
    assert.equal(DriveDecisions.plannedMonthly({ monthlyDesiredToday: 50 }, -100), 0);
});
