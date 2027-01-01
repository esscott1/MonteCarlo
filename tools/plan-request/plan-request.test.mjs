// Checks the plan behind Play the game (wwwroot/plan-request.js; run by ci.yml: node --test): a saved inputs file's
// inputs as the /api/run body the Scenario runner would post for them, a request back as a plan, and a tier's limits.
// The browser suite's play-drive.spec.js compares the game's request with the Scenario runner's own in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const wwwroot = join(here, '..', '..', 'MonteCarloSimulation.Web', 'wwwroot');
const context = { window: {} };
for (const script of ['date-fields.js', 'life-phases.js', 'annuity-payment.js', 'inputs-file.js', 'plan-request.js']) {
    vm.runInNewContext(readFileSync(join(wwwroot, script), 'utf8'), context);
}
const { PlanRequest, InputsFile } = context.window;
// Values made inside the VM have their own prototypes, which deepEqual tells apart; JSON also turns NaN into null, as
// the page's own JSON.stringify does when it posts
const plain = (value) => JSON.parse(JSON.stringify(value));

const example = (name) => InputsFile.parse(readFileSync(join(here, '..', 'inputs-file', `${name}.json`), 'utf8')).file.inputs;
const everything = () => true;
const nothing = () => false;
const SHARES = { brokerageGainShare: 0.5, rothBasisShare: 1 };
// A rate service that remembers what it was asked
function rates(per100k = 650) {
    const asked = [];
    return { asked, rate: async (key) => { asked.push(plain(key)); return per100k === null ? null : { monthlyPer100k: per100k }; } };
}
const request = async (inputs, options = {}) => plain(await PlanRequest.toRequest(inputs, { can: everything, ...rates(), ...options }));

// --- A file as a request ---

test('the version 3 example file is the request the Scenario runner posts for it', async () => {
    assert.deepEqual(await request(example('version-3-runner')), {
        request: {
            years: 38,
            iterations: 99,
            withdrawal: 96000,
            spendingEvents: [
                { kind: 'mortgage', date: '2036-05-01', monthlyChange: -500, futureDollars: true },
                { kind: 'medicare', date: '2034-07-01', premium: 1400, costs: 500, futureDollars: false },
                { kind: 'other', date: '2030-01-01', monthlyChange: 300, futureDollars: false, name: 'Travel' },
                // It still follows the tab's Later-life care age, 88 in this file, so it stands on that birthday
                { kind: 'care', date: '2057-07-07', monthlyChange: 1000, futureDollars: true },
            ],
            birthdate: '1969-07-07',
            retirementDate: '2027-01-01',
            initialTaxableBalance: 500000,
            initialRothBasis: 30000,
            initialRothUnrealizedGain: 7500,
            initialBrokerageBasis: 200000,
            initialBrokerageUnrealizedGain: 250000,
            moneyArrivals: [{ amount: 250000, years: 5, kind: 'afterTax' }],
            employment: { monthlyGross: 5000, startDate: '2027-01-01', endDate: '2030-06-30' },
            socialSecurityStartDate: '2031-07-07',
            socialSecurityMonthlyAmount: 2500,
            annualStandardDeduction: 16000,
            filingStatus: 'single',
            enableRothConversions: true,
            annuities: [{ monthlyAmount: 1300, investment: 200000, type: 'dia', startDate: '2031-01-01', cola: false, paidWith: 'taxDeferred', purchaseDate: '2030-01-01' }],
            stockBondCorrelation: 0.1,
            stockAllocation: 0.6, bondAllocation: 0.3, cashAllocation: 0.1,
            stockReturn: 0.08, stockStdDev: 0.19, bondReturn: 0.045, bondStdDev: 0.04, cashReturn: 0.035, cashStdDev: 0.01,
        },
        phaseAges: { slowGoAge: 72, laterLifeAge: 88 },
    });
});

test('the version 1 and 2 example files convert too: no events, and events without later-life care', async () => {
    const v1 = await request(example('version-1-runner'));
    assert.deepEqual(v1.request.spendingEvents, []);
    assert.deepEqual(v1.phaseAges, { slowGoAge: 75, laterLifeAge: 85 });
    assert.equal(v1.request.withdrawal, 96000);
    const v2 = await request(example('version-2-runner'));
    assert.deepEqual(v2.request.spendingEvents.map((event) => event.kind), ['mortgage', 'medicare', 'other']);
    const v3 = await request(example('version-3-runner'));
    assert.deepEqual({ ...v2.request, spendingEvents: [] }, { ...v3.request, spendingEvents: [] });
});

test('a game always runs 99 markets, whatever the file says', async () => {
    const inputs = example('version-3-runner');
    inputs.runner.iterations = '5000';
    assert.equal((await request(inputs)).request.iterations, 99);
    assert.equal(PlanRequest.ITERATIONS, 99);
});

test('a Spending Optimizer file is reported as incomplete', async () => {
    for (const name of ['version-1-optimizer', 'version-2-optimizer', 'version-3-optimizer']) {
        assert.equal(PlanRequest.complete(example(name)), false);
        assert.deepEqual(await request(example(name)), { failed: 'incomplete' });
    }
    assert.equal(PlanRequest.complete(example('version-3-runner')), true);
});

// --- The fields, read as the Scenario runner reads them ---

test('money keeps two decimals and loses its commas; an empty field is sent as null', async () => {
    const inputs = example('version-3-runner');
    inputs.shared.taxDeferred = '1,234.567';
    inputs.shared.roth = { basis: '', gain: '10' };
    inputs.runner.monthlySpending = '';
    const { request: r } = await request(inputs);
    assert.equal(r.initialTaxableBalance, 1234.57);
    assert.equal(r.initialRothBasis, null);
    assert.equal(r.initialRothUnrealizedGain, 10);
    assert.equal(r.withdrawal, null);
});

test('the mix is sent as fractions, an empty number as 0', async () => {
    const inputs = example('version-3-runner');
    inputs.shared.assets = { ...inputs.shared.assets, stockAllocation: '62.5', cashReturn: '', stockBondCorrelation: '-0.25' };
    const { request: r } = await request(inputs);
    assert.equal(r.stockAllocation, 0.625);
    assert.equal(r.cashReturn, 0);
    assert.equal(r.stockBondCorrelation, -0.25);
});

test('the plan\'s years come from the age: 0 when the age or a date can\'t give them', async () => {
    const years = async (change) => {
        const inputs = example('version-3-runner');
        Object.assign(inputs.shared, change);
        return (await request(inputs)).request.years;
    };
    assert.equal(await years({}), 38);
    assert.equal(await years({ planThroughAge: '90' }), 33);
    assert.equal(await years({ balancesAsOf: '2027-07-07' }), 37);   // the 58th birthday is had by then
    assert.equal(await years({ planThroughAge: '57' }), 0);          // not past the age at the start
    assert.equal(await years({ planThroughAge: '111' }), 0);
    assert.equal(await years({ planThroughAge: '' }), 0);
    assert.equal(await years({ planThroughAge: '90.5' }), 0);
    assert.equal(await years({ birthdate: 'soon' }), 0);
});

test('no pay is no job; with pay its dates are sent, an empty one as null', async () => {
    const inputs = example('version-3-runner');
    inputs.shared.job = { monthlyPay: '0', startDate: '2027-01-01', lastDay: '2030-06-30' };
    assert.equal((await request(inputs)).request.employment, null);
    inputs.shared.job = { monthlyPay: '', startDate: '', lastDay: '' };
    assert.equal((await request(inputs)).request.employment, null);
    inputs.shared.job = { monthlyPay: '7,500', startDate: '', lastDay: '2031-12-31' };
    assert.deepEqual((await request(inputs)).request.employment, { monthlyGross: 7500, startDate: null, endDate: '2031-12-31' });
});

test('a date that isn\'t one is sent empty, as a date field would hold it', async () => {
    const inputs = example('version-3-runner');
    inputs.shared.birthdate = '1969-02-30';
    inputs.runner.socialSecurity.startDate = 'later';
    const { request: r } = await request(inputs);
    assert.equal(r.birthdate, '');
    assert.equal(r.socialSecurityStartDate, '');
});

test('Medicare starts the first of the 65th-birthday month, at the estimate unless the costs are the visitor\'s own', async () => {
    const inputs = example('version-3-runner');
    inputs.shared.events = [{ kind: 'medicare', premium: '900', futureDollars: false }];
    const single = (await request(inputs)).request.spendingEvents[0];
    assert.deepEqual(single, { kind: 'medicare', date: '2034-07-01', premium: 900, costs: 432, futureDollars: false });
    inputs.shared.filingStatus = 'married';
    assert.equal((await request(inputs)).request.spendingEvents[0].costs, 864);
    inputs.shared.events[0].costs = '700';
    assert.equal((await request(inputs)).request.spendingEvents[0].costs, 700);
});

test('later-life care keeps its own date once it no longer follows the age; wrong ages fall back to 75 and 85', async () => {
    const inputs = example('version-3-runner');
    inputs.shared.events = [{ kind: 'care', date: '2050-03-01', monthlyChange: '1000', futureDollars: true, followsAge: false }];
    assert.equal((await request(inputs)).request.spendingEvents[0].date, '2050-03-01');
    inputs.shared.events[0].followsAge = true;
    inputs.shared.lifePhases = { slowGoAge: '90', laterLifeAge: '80' };   // out of order
    const answer = await request(inputs);
    assert.deepEqual(answer.phaseAges, { slowGoAge: 75, laterLifeAge: 85 });
    assert.equal(answer.request.spendingEvents[0].date, '2054-07-07');
});

// --- Annuities ---

test('an annuity with its own quote asks for no rate', async () => {
    const service = rates();
    const { request: r } = await request(example('version-3-runner'), service);
    assert.equal(r.annuities[0].monthlyAmount, 1300);
    assert.deepEqual(service.asked, []);
});

test('an annuity without its own quote is paid today\'s rate for its age and wait, a tenth less with the rising payment', async () => {
    const inputs = example('version-3-runner');
    inputs.runner.annuities = [
        { type: 'spia', price: '400000', paidWith: 'afterTax', purchaseDate: '2035-07-07', cola: false, ownQuote: false },
        { type: 'dia', price: '200,000', paidWith: 'taxDeferred', purchaseDate: '2030-01-01', startDate: '2031-07-01', cola: true, ownQuote: false, rateSex: 'female' },
    ];
    const service = rates(650);
    const { request: r } = await request(inputs, service);
    assert.deepEqual(r.annuities, [
        { monthlyAmount: 2600, investment: 400000, type: 'spia', startDate: null, cola: false, paidWith: 'afterTax', purchaseDate: '2035-07-07' },
        { monthlyAmount: 1170, investment: 200000, type: 'dia', startDate: '2031-07-01', cola: true, paidWith: 'taxDeferred', purchaseDate: '2030-01-01' },
    ]);
    assert.deepEqual(service.asked, [{ age: '65.9986', sex: 'male', wait: 0 }, { age: '60.4873', sex: 'female', wait: 18 }]);

    // Without the Pro feature every rate is a man's
    const plus = rates(650);
    await request(inputs, { ...plus, can: (feature) => feature !== 'annuity-gender' });
    assert.deepEqual(plus.asked.map((key) => key.sex), ['male', 'male']);
});

test('a rate that can\'t be had stops the request; an annuity without its dates is sent without a payment', async () => {
    const inputs = example('version-3-runner');
    inputs.runner.annuities = [{ type: 'spia', price: '400000', paidWith: 'afterTax', purchaseDate: '2035-07-07', cola: false, ownQuote: false }];
    assert.deepEqual(await request(inputs, rates(null)), { failed: 'rate' });
    inputs.runner.annuities[0].purchaseDate = '';
    const service = rates();
    const { request: r } = await request(inputs, service);
    assert.deepEqual(r.annuities[0], { monthlyAmount: null, investment: 400000, type: 'spia', startDate: null, cola: false, paidWith: 'afterTax', purchaseDate: null });
    assert.deepEqual(service.asked, []);
});

// --- A request back as a plan ---

test('a request converts back to the plan it came from, for every example file', async () => {
    for (const name of ['version-1-runner', 'version-2-runner', 'version-3-runner']) {
        const inputs = example(name);
        const { request: r } = await request(inputs);
        const expected = plain(inputs);
        // The one thing a request says differently: a care event that follows its age stands on that birthday
        expected.shared.events.filter((event) => event.kind === 'care').forEach((event) => { event.date = '2057-07-07'; });
        assert.deepEqual(plain(PlanRequest.toInputs(r, inputs)), expected, name);
    }
});

test('a changed request changes only those fields of the plan', async () => {
    const inputs = example('version-3-runner');
    inputs.shared.taxDeferred = '500,000.00';
    const { request: r } = await request(inputs);
    const changed = {
        ...r,
        withdrawal: 90000,
        socialSecurityStartDate: '2036-07-07', socialSecurityMonthlyAmount: 3100.5,
        employment: { ...r.employment, endDate: '2028-12-31' },
        spendingEvents: [...r.spendingEvents, { kind: 'other', date: '2040-01-01', monthlyChange: -300, futureDollars: false, name: 'Spending change' }],
        annuities: [...r.annuities, { monthlyAmount: 1950, investment: 300000, type: 'spia', startDate: null, cola: true, paidWith: 'afterTax', purchaseDate: '2040-01-01' }],
    };
    const plan = plain(PlanRequest.toInputs(changed, inputs));
    assert.equal(plan.shared.taxDeferred, '500,000.00');
    assert.equal(plan.runner.monthlySpending, '7500');
    assert.deepEqual(plan.runner.socialSecurity, { startDate: '2036-07-07', monthlyAmount: '3100.5' });
    assert.deepEqual(plan.shared.job, { monthlyPay: '5000', startDate: '2027-01-01', lastDay: '2028-12-31' });
    assert.deepEqual(plan.shared.events[4], { kind: 'other', name: 'Spending change', date: '2040-01-01', monthlyChange: '-300', futureDollars: false });
    // An annuity the plan didn't hold keeps its payment as its own quote
    assert.deepEqual(plan.runner.annuities[1], {
        type: 'spia', price: '300000', paidWith: 'afterTax', purchaseDate: '2040-01-01', cola: true, ownQuote: true, monthlyPayment: '1950',
    });
    // And the plan still reads as a saved inputs file
    assert.equal(InputsFile.parse(InputsFile.build('runner', '2027-01-15', plan)).error, undefined);
    assert.deepEqual(plain((await request(plan)).request), plain(changed));
});

test('a request without a job keeps the plan\'s job dates and no pay', async () => {
    const inputs = example('version-3-runner');
    const { request: r } = await request(inputs);
    const plan = plain(PlanRequest.toInputs({ ...r, employment: null }, inputs));
    assert.deepEqual(plan.shared.job, { monthlyPay: '0', startDate: '2027-01-01', lastDay: '2030-06-30' });
});

// --- A tier's limits ---

test('a visitor with every feature keeps the plan as it is', () => {
    const inputs = example('version-3-runner');
    const limited = PlanRequest.limit(inputs, { can: everything, freeDefaults: SHARES });
    assert.deepEqual(plain(limited), { inputs: plain(inputs), changed: [] });
});

test('a Free visitor runs the Free values, and hears which kinds changed', async () => {
    const inputs = example('version-3-runner');
    inputs.shared.assets = { ...inputs.shared.assets, stockReturn: '9' };
    inputs.shared.standardDeduction = '20000';
    inputs.runner.annuities[0].cola = true;
    const { inputs: limited, changed } = PlanRequest.limit(inputs, { can: nothing, freeDefaults: SHARES });
    assert.deepEqual(plain(changed), ['assetReturns', 'accountSplit', 'rothConversions', 'moneyArriving', 'standardDeduction', 'events', 'annuities']);
    const { request: r } = await request(limited, { can: nothing });
    assert.equal(r.stockReturn, 0.08);
    assert.equal(r.stockAllocation, 0.6);                    // the allocation is every visitor's own
    assert.equal(r.annualStandardDeduction, 16000);
    assert.equal(r.enableRothConversions, false);
    assert.deepEqual(r.moneyArrivals, [{ amount: 0, years: 10, kind: 'afterTax' }]);
    assert.deepEqual(r.spendingEvents, []);
    assert.deepEqual(r.annuities, []);
    // Each account's total, split by the Free shares: Roth all basis, Brokerage half gain
    assert.deepEqual([r.initialRothBasis, r.initialRothUnrealizedGain], [37500, 0]);
    assert.deepEqual([r.initialBrokerageBasis, r.initialBrokerageUnrealizedGain], [225000, 225000]);
    assert.equal(r.initialTaxableBalance, 500000);
    // The plan given is left as it was
    assert.equal(inputs.shared.standardDeduction, '20000');
    assert.equal(inputs.shared.events.length, 4);
});

test('a plan already at the Free values changes nothing, and a married household gets its own deduction', () => {
    const inputs = example('version-3-runner');
    Object.assign(inputs.shared, {
        filingStatus: 'married', standardDeduction: '32000', allowRothConversions: false, events: [],
        moneyArriving: [{ amount: '0', years: '3', kind: 'taxDeferred' }],
        roth: { basis: '37500', gain: '0', total: '37500' }, brokerage: { basis: '225000', gain: '225000', total: '450000' },
    });
    inputs.runner.annuities = [];
    const { inputs: limited, changed } = PlanRequest.limit(inputs, { can: nothing, freeDefaults: SHARES });
    assert.deepEqual(plain(changed), []);
    assert.equal(limited.shared.standardDeduction, '32000');
    assert.deepEqual(plain(limited.shared.moneyArriving), [{ amount: '0', years: '10', kind: 'afterTax' }]);
});

test('a visitor with annuities but not the rising payment loses only that', () => {
    const inputs = example('version-3-runner');
    inputs.runner.annuities[0].cola = true;
    const { inputs: limited, changed } = PlanRequest.limit(inputs, { can: (feature) => feature !== 'annuity-cola', freeDefaults: SHARES });
    assert.deepEqual(plain(changed), ['annuityCola']);
    assert.equal(limited.runner.annuities[0].cola, false);
    assert.equal(limited.runner.annuities.length, 1);
});

// --- The values this file holds are the Scenario runner's own ---

test('the Free values and the Medicare costs are the ones index.html holds', () => {
    const html = readFileSync(join(wwwroot, 'index.html'), 'utf8');
    const attribute = (name, which) => new RegExp(`name="${name}"[^>]*\\s${which}="([^"]*)"`).exec(html)?.[1];
    for (const [name, value] of Object.entries(PlanRequest.FREE.assets)) assert.equal(attribute(name, 'value'), value, name);
    assert.equal(attribute('annualStandardDeduction', 'value').replace(/,/g, ''), PlanRequest.FREE.standardDeduction.single);
    assert.equal(attribute('annualStandardDeduction', 'data-married-value').replace(/,/g, ''), PlanRequest.FREE.standardDeduction.married);
    assert.equal(attribute('arrivalAmount0', 'data-free-value'), PlanRequest.FREE.arrival.amount);
    assert.equal(attribute('arrivalYears0', 'value'), PlanRequest.FREE.arrival.years);
    assert.equal(attribute('arrivalKind0', 'data-free-value'), PlanRequest.FREE.arrival.kind);
    assert.equal(attribute('enableRothConversions', 'data-free-value'), 'false');
    // The most runs the Scenario runner takes
    assert.equal(attribute('iterations', 'max'), String(PlanRequest.ITERATIONS));
    const medicare = /data-part-b="([\d.]+)" data-part-d="([\d.]+)" data-supplement="([\d.]+)"/.exec(html);
    assert.deepEqual(medicare.slice(1).map(Number), [PlanRequest.MEDICARE.partB, PlanRequest.MEDICARE.partD, PlanRequest.MEDICARE.supplement]);
});
