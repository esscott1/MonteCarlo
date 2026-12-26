// Checks the Scenario runner's shared links (wwwroot/scenario-link.js; run by ci.yml: node --test): a request survives
// the round trip, a damaged link is refused whole, each version's order never drifts (version 1 links still open, as
// one row each, version 1 and 2 links with no job, and versions 1 to 3 with no withdrawal changes), and the paid
// features a link's inputs use follow the server's Free-tier rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot', 'scenario-link.js');
const context = { window: {}, btoa, atob };
vm.runInNewContext(readFileSync(script, 'utf8'), context);
const { encode, decode, featuresNeeded, mapArrivalPurchase } = context.window.ScenarioLink;
// Objects made in the script's context have their own prototypes, so compare them as plain data
const plain = (value) => JSON.parse(JSON.stringify(value));

// The Scenario runner's defaults, as its submit handler sends them: one money-arriving row, no annuity
const pageDefaults = {
    years: 40, iterations: 20, withdrawal: 96000, birthdate: '1969-07-07', retirementDate: '2027-01-01', filingStatus: 'single',
    initialTaxableBalance: 1000000, initialRothBasis: 15000, initialRothUnrealizedGain: 5000,
    initialBrokerageBasis: 100000, initialBrokerageUnrealizedGain: 300000, enableRothConversions: true,
    socialSecurityMonthlyAmount: 2750, socialSecurityStartDate: '2031-07-07',
    annualStandardDeduction: 16000,
    stockAllocation: 0.6, bondAllocation: 0.3, cashAllocation: 0.1, stockReturn: 0.08, stockStdDev: 0.19,
    bondReturn: 0.045, bondStdDev: 0.04, cashReturn: 0.035, cashStdDev: 0.01, stockBondCorrelation: 0.1,
    moneyArrivals: [{ amount: 1000000, years: 10, kind: 'afterTax' }],
    annuities: [],
    employment: null,
    withdrawalChanges: [],
};

// A job: $9,500 a month from the plan start to the last day of June 2031
const job = { monthlyGross: 9500, startDate: '2027-01-01', endDate: '2031-06-30' };

const defaults = {
    standardDeduction: { single: 16000, married: 32000 },
    assetMix: { stockReturn: 0.08, stockStdDev: 0.19, bondReturn: 0.045, bondStdDev: 0.04, cashReturn: 0.035, cashStdDev: 0.01, stockBondCorrelation: 0.1 },
    shares: { rothBasisShare: 1, brokerageGainShare: 0.5 },
};

// What a Free visitor's page sends with its defaults: no conversions, its locked row at $0, the totals split by the Free shares
const freeRequest = {
    ...pageDefaults, enableRothConversions: false, moneyArrivals: [{ amount: 0, years: 10, kind: 'afterTax' }],
    initialRothBasis: 20000, initialRothUnrealizedGain: 0, initialBrokerageBasis: 200000, initialBrokerageUnrealizedGain: 200000,
};

const spia = (annuity) => ({
    monthlyAmount: 2600, investment: 400000, type: 'spia', startDate: null, taxDeferred: false, cola: false, paidWith: 'owned', purchaseDate: null, ...annuity,
});
const dia = (annuity) => spia({ type: 'dia', startDate: '2029-03-15', ...annuity });
const withAnnuities = (...annuities) => ({ ...pageDefaults, annuities });

// Two arrivals of both kinds and two annuities, on their own terms: one owned, one a planned purchase with Brokerage money
const rows = {
    ...pageDefaults,
    moneyArrivals: [{ amount: 1000000, years: 10, kind: 'afterTax' }, { amount: 350000, years: 4, kind: 'taxDeferred' }],
    annuities: [
        spia({ taxDeferred: true }),
        dia({ monthlyAmount: 1800.5, investment: 250000, cola: true, paidWith: 'brokerage', purchaseDate: '2028-06-01' }),
    ],
};

const toBase64Url = (text) => btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
// Rebuilds a hash of a version from its values, so a test can damage one
const hashOf = (values, version = 4) => `s=${version}.${toBase64Url(values.join('~'))}`;
const valuesOf = (hash) => atob(hash.slice(4).replaceAll('-', '+').replaceAll('_', '/')).split('~');

// The version-1 link of the page's defaults, made before version 2 (pinned: its order never changes)
const PINNED_V1 = 's=1.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xMDAwMDAwfjEwfjE2MDAwfjYwfjMwfjEwfjh-MTl-NC41fjR-My41fjF-MC4xfjA';
// The version-3 link of rows with a job (pinned: its order never changes)
const PINNED_V3 = 's=3.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-b35-MTgwMC41fjI1MDAwMH5kfjIwMjkwMzE1fjB-MX4yfmJ-MjAyODA2MDF-OTUwMH4yMDI3MDEwMX4yMDMxMDYzMA';
// Two withdrawal changes, in the page's order: $6,500 a month from year 15, then $8,000 from year 5
const changes = [{ year: 15, amount: 6500 * 12 }, { year: 5, amount: 8000 * 12 }];
// The version-4 link of rows with a job and the two changes (pinned: its order never changes)
const PINNED_V4 = 's=4.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-b35-MTgwMC41fjI1MDAwMH5kfjIwMjkwMzE1fjB-MX4yfmJ-MjAyODA2MDF-OTUwMH4yMDI3MDEwMX4yMDMxMDYzMH4yfjY1MDB-MTV-ODAwMH41';
// Version 1 with its annuity: the flag set and the annuity's values after it
const v1WithAnnuity = (annuityValues) => hashOf([...valuesOf(PINNED_V1).slice(0, -1), '1', ...annuityValues], 1);

test('a request survives the round trip, with 0 to 3 arrivals and 0 to 3 annuities', () => {
    const arrivals = [{ amount: 1000000, years: 10, kind: 'afterTax' }, { amount: 350000, years: 4, kind: 'taxDeferred' }, { amount: 0, years: 0, kind: 'afterTax' }];
    const annuities = [
        spia({}),
        dia({ taxDeferred: true, paidWith: 'roth', purchaseDate: '2028-01-01' }),
        spia({ cola: true, monthlyAmount: 2340, paidWith: 'taxDeferred', purchaseDate: '2033-01-01' }),
    ];
    for (const request of [
        pageDefaults,
        freeRequest,
        rows,
        { ...pageDefaults, filingStatus: 'married', annualStandardDeduction: 32000, withdrawal: 8000.5 * 12, stockReturn: 0.0725, stockBondCorrelation: -0.25 },
        ...[0, 1, 2, 3].flatMap((n) => [0, 1, 2, 3].map((m) => ({ ...pageDefaults, moneyArrivals: arrivals.slice(0, n), annuities: annuities.slice(0, m) }))),
        { ...pageDefaults, employment: job },
        { ...rows, employment: { ...job, monthlyGross: 12000.5 } },
        { ...pageDefaults, moneyArrivals: [], employment: job },
        ...[1, 2, 5].map((n) => ({ ...pageDefaults, withdrawalChanges: [1, 2, 3, 4, 5].slice(0, n).map((y) => ({ year: y * 6, amount: (7000 + y * 250.5) * 12 })) })),
        { ...rows, employment: job, withdrawalChanges: changes },
    ]) {
        assert.deepEqual(plain(decode(encode(request))), request);
        assert.deepEqual(plain(decode(`#${encode(request)}`)), request);
    }
});

test('a link writes version 4', () => {
    assert.match(encode(pageDefaults), /^s=4\.[A-Za-z0-9_-]+$/);
});

test('withdrawal changes follow the job: a count, then each one\'s monthly amount and year', () => {
    // None: just 0
    assert.equal(valuesOf(encode(pageDefaults)).at(-1), '0');
    assert.deepEqual(valuesOf(encode({ ...pageDefaults, withdrawalChanges: changes })).slice(-5), ['2', '6500', '15', '8000', '5']);
    // A request without the field at all has none
    const { withdrawalChanges, ...older } = pageDefaults;
    assert.deepEqual(plain(decode(encode(older))), pageDefaults);
    // More than five are cut to five
    const six = [1, 2, 3, 4, 5, 6].map((year) => ({ year, amount: 60000 }));
    assert.equal(plain(decode(encode({ ...pageDefaults, withdrawalChanges: six }))).withdrawalChanges.length, 5);
});

test('version 4 keeps its order: a link made today still opens the same scenario', () => {
    const scenario = { ...rows, employment: job, withdrawalChanges: changes };
    assert.equal(encode(scenario), PINNED_V4);
    assert.deepEqual(plain(decode(PINNED_V4)), scenario);
});

test('a job with no pay writes no dates, and opens as no job', () => {
    for (const employment of [null, { ...job, monthlyGross: 0 }, { monthlyGross: 0, startDate: '', endDate: '' }]) {
        const values = valuesOf(encode({ ...pageDefaults, employment }));
        assert.equal(values.at(-2), '0');
        assert.equal(values.length, valuesOf(encode(pageDefaults)).length);
        assert.equal(plain(decode(encode({ ...pageDefaults, employment }))).employment, null);
    }
    // A request without the field at all is no job too
    const { employment, ...older } = pageDefaults;
    assert.deepEqual(plain(decode(encode(older))), pageDefaults);
    // With pay: the pay, then the dates
    assert.deepEqual(valuesOf(encode({ ...pageDefaults, employment: job })).slice(-4, -1), ['9500', '20270101', '20310630']);
});

test('a version 3 link still opens, with no withdrawal changes', () => {
    const scenario = { ...rows, employment: job };
    assert.deepEqual(plain(decode(PINNED_V3)), scenario);
    // It's today's link without the changes' count
    assert.deepEqual(valuesOf(PINNED_V3), valuesOf(encode(scenario)).slice(0, -1));
});

test('a version 2 link still opens, with no job', () => {
    const pinned = 's=2.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-b35-MTgwMC41fjI1MDAwMH5kfjIwMjkwMzE1fjB-MX4yfmJ-MjAyODA2MDE';
    assert.deepEqual(plain(decode(pinned)), rows);
    assert.equal(plain(decode(pinned)).employment, null);
    assert.deepEqual(plain(decode(pinned)).withdrawalChanges, []);
});

test('a version 1 link still opens: its inheritance and annuity as one row each', () => {
    assert.deepEqual(plain(decode(PINNED_V1)), pageDefaults);
    // Without an inheritance: no rows
    const noInheritance = hashOf(valuesOf(PINNED_V1).map((v, i) => (i === 14 ? '0' : v)), 1);
    assert.deepEqual(plain(decode(noInheritance)).moneyArrivals, []);
    // With a DIA, its COLA rate read and dropped (an older link's 3% opens at the app's one rate)
    assert.deepEqual(plain(decode(v1WithAnnuity(['2600', '400000', 'd', '20290315', '1', '1', '3']))),
        withAnnuities(dia({ taxDeferred: true, cola: true })));
    assert.deepEqual(plain(decode(v1WithAnnuity(['2600', '400000', 's', '', '0', '0', '2']))), withAnnuities(spia({})));
    // Damaged version 1 links are still refused whole
    assert.equal(decode(v1WithAnnuity(['2600', '400000', 'd', '', '1', '1', '2'])), null, 'a DIA needs its start date');
    assert.equal(decode(v1WithAnnuity(['2600', '400000', 's', '', '0', '0'])), null, 'an annuity value missing');
    assert.equal(decode(hashOf([...valuesOf(PINNED_V1).slice(0, -1), '1'], 1)), null, 'an annuity flagged but not there');
    assert.equal(decode(hashOf(valuesOf(PINNED_V1).slice(0, -1), 1)), null, 'a value missing');
});

test('the COLA has one rate: a link writes 2%, and any number still opens, at 2%', () => {
    // The rate is the fifth value from the end, before what paid, the purchase date, the job's 0 and the changes' 0
    const values = valuesOf(encode(withAnnuities(spia({ cola: true }))));
    assert.equal(values.at(-5), '2');
    assert.deepEqual(plain(decode(hashOf(values.map((v, i, all) => (i === all.length - 5 ? '3' : v))))), withAnnuities(spia({ cola: true })));
    assert.equal(decode(hashOf(values.map((v, i, all) => (i === all.length - 5 ? 'x' : v)))), null);
});

test('a SPIA leaves out the start date it does not use', () => {
    const values = valuesOf(encode(withAnnuities(spia({ startDate: '2030-01-01' }))));
    assert.equal(values.at(-8), '');
});

test('a planned purchase keeps what pays for it, and a purchase date only for a balance', () => {
    for (const [paidWith, letter] of [['owned', 'o'], ['taxDeferred', 't'], ['brokerage', 'b'], ['roth', 'r']]) {
        const balance = paidWith !== 'owned';
        const annuity = spia({ paidWith, purchaseDate: '2031-07-01' });
        const values = valuesOf(encode(withAnnuities(annuity)));
        assert.equal(values.at(-4), letter, paidWith);
        assert.equal(values.at(-3), balance ? '20310701' : '', paidWith);
        assert.deepEqual(plain(decode(encode(withAnnuities(annuity)))), withAnnuities({ ...annuity, purchaseDate: balance ? '2031-07-01' : null }));
    }
    // Money arriving no longer pays for an annuity: a request that still says so is written as already owned
    for (const paidWith of ['arrival1', 'arrival2', 'arrival3']) {
        const values = valuesOf(encode(withAnnuities(spia({ paidWith, purchaseDate: '2031-07-01' }))));
        assert.equal(values.at(-4), 'o', paidWith);
        assert.equal(values.at(-3), '', paidWith);
    }
    // A request without paidWith is owned
    const { paidWith, purchaseDate, ...older } = spia({});
    assert.deepEqual(plain(decode(encode(withAnnuities(older)))), withAnnuities(spia({})));
    // An unknown source or a bad date is refused whole
    const values = valuesOf(encode(withAnnuities(spia({ paidWith: 'roth', purchaseDate: '2031-07-01' }))));
    assert.equal(decode(hashOf(values.map((v, i, all) => (i === all.length - 4 ? 'x' : v)))), null);
    assert.equal(decode(hashOf(values.map((v, i, all) => (i === all.length - 3 ? '20310231' : v)))), null);
});

// An older link whose annuity was paid with a money-arriving row ('1'-'3'): rows' after-tax year-10 row and Tax Deferred
// year-4 row, the plan starting 2027-01-01. The annuity's values are written as a Brokerage purchase, then the letter is
// swapped in and the purchase date left empty, as those links had it.
function oldArrivalLink(annuity, letter, version) {
    const request = { ...rows, annuities: [{ ...annuity, paidWith: 'brokerage', purchaseDate: '2030-01-01' }] };
    const values = valuesOf(encode(request));
    const job = values.length - 2; // no job: one 0, then no changes: another 0
    values[job - 2] = letter;
    values[job - 1] = '';
    return hashOf(values.slice(0, version === 2 ? job : job + 1), version);
}

test('an older link paid with money arriving opens as a purchase from the account the money lands in', () => {
    const level = spia({ monthlyAmount: 2100, investment: 300000 });
    const colaDia = dia({ monthlyAmount: 1800.5, investment: 250000, cola: true });
    for (const version of [2, 3]) {
        for (const annuity of [level, colaDia]) {
            // After-tax money arriving in year 10 lands in Brokerage; it buys on January 1, 2038
            assert.deepEqual(plain(decode(oldArrivalLink(annuity, '1', version))).annuities,
                [{ ...annuity, paidWith: 'brokerage', purchaseDate: '2038-01-01', arrival: 1 }], `v${version} row 1`);
            // Tax Deferred money arriving in year 4 lands in Tax Deferred; it buys on January 1, 2032
            assert.deepEqual(plain(decode(oldArrivalLink(annuity, '2', version))).annuities,
                [{ ...annuity, paidWith: 'taxDeferred', purchaseDate: '2032-01-01', arrival: 2 }], `v${version} row 2`);
            // A row the link doesn't have: already owned
            assert.deepEqual(plain(decode(oldArrivalLink(annuity, '3', version))).annuities,
                [{ ...annuity, paidWith: 'owned', purchaseDate: null }], `v${version} row 3`);
            // The rest of the scenario is unchanged, its rows keeping their amounts
            assert.deepEqual(plain(decode(oldArrivalLink(annuity, '1', version))).moneyArrivals, rows.moneyArrivals);
        }
    }
    // Opened and shared again, it's written as the Brokerage purchase it became
    const reopened = plain(decode(oldArrivalLink(level, '1', 3)));
    const { arrival, ...written } = reopened.annuities[0];
    assert.deepEqual(plain(decode(encode(reopened))).annuities, [written]);
});

test('mapArrivalPurchase maps only a money-arriving purchase, as MoneyArrival.PurchaseDate dates it', () => {
    const request = { retirementDate: '2027-07-01', moneyArrivals: [{ amount: 500000, years: 0, kind: 'afterTax' }, { amount: 1, years: 2.5, kind: 'taxDeferred' }] };
    // Year 0 is 2027: it buys on January 1, 2028
    assert.deepEqual(plain(mapArrivalPurchase(spia({ paidWith: 'arrival1' }), request)),
        spia({ paidWith: 'brokerage', purchaseDate: '2028-01-01', arrival: 1 }));
    // A row with no whole number of years can't be dated: already owned
    assert.deepEqual(plain(mapArrivalPurchase(spia({ paidWith: 'arrival2' }), request)), spia({}));
    // Every other annuity is left as it is
    for (const annuity of [spia({}), spia({ paidWith: 'roth', purchaseDate: '2030-01-01' })])
        assert.equal(mapArrivalPurchase(annuity, request), annuity);
});

test('the default scenario makes a short link', () => {
    const link = `https://montecarlo.otsconsulting.ai/index.html#${encode(pageDefaults)}`;
    assert.ok(link.length < 350, `${link.length} characters`);
    const full = `https://montecarlo.otsconsulting.ai/index.html#${encode({ ...rows, annuities: [...rows.annuities, dia({})], moneyArrivals: [...rows.moneyArrivals, { amount: 5, years: 1, kind: 'afterTax' }] })}`;
    assert.ok(full.length < 600, `${full.length} characters with three of each`);
});

test('a damaged link is refused whole', () => {
    const good = valuesOf(encode(rows));
    const base = 25; // the fields before the arrival count
    const damaged = (index, value) => hashOf(good.map((v, i) => (i === index ? value : v)));
    for (const hash of [
        '', '#', 's=2.', 's=5.' + encode(pageDefaults).slice(4), 'x=2.' + encode(pageDefaults).slice(4), 's=2.not*base64',
        encode(pageDefaults) + '%',
        hashOf(good.slice(0, -1)),                 // a value missing
        hashOf([...good, '0']),                    // one too many
        hashOf(good.slice(0, base)),               // no counts at all
        damaged(0, ''), damaged(0, 'abc'), damaged(0, '0x10'), damaged(2, 'Infinity'), damaged(2, '1e999'),
        damaged(3, '19690230'), damaged(3, '1969-07-07'), damaged(5, 'x'), damaged(11, 'true'),
        damaged(base, '4'), damaged(base, '1'), damaged(base, '-1'), damaged(base, 'x'), damaged(base, '01'),  // the arrival count
        damaged(base + 3, 'z'),                    // an arrival's kind
        damaged(base + 7, '3'), damaged(base + 7, 'q'), // the annuity count
        damaged(base + 10, 'q'),                   // an annuity's type
    ]) {
        assert.equal(decode(hash), null, hash);
    }
    const second = base + 8 + 7; // the second annuity's values
    assert.equal(decode(damaged(second + 3, '')), null, 'a DIA needs its start date');
    assert.equal(decode(damaged(second + 4, 'yes')), null, 'a bad flag');
    // The job: a bad or negative pay, pay without its dates, a bad date, dates after no pay
    const withJob = valuesOf(encode({ ...rows, employment: job }));
    const jobAt = withJob.length - 4;
    for (const values of [
        withJob.map((v, i) => (i === jobAt ? 'x' : v)),
        withJob.map((v, i) => (i === jobAt ? '-1' : v)),
        withJob.slice(0, -1),
        withJob.slice(0, -2),
        withJob.map((v, i) => (i === jobAt + 2 ? '20310631' : v)),
        withJob.map((v, i) => (i === jobAt ? '0' : v)),
    ]) {
        assert.equal(decode(hashOf(values)), null, values.slice(jobAt).join('~'));
    }
    // A version 2 link is read without one, and a version 3 link without the changes
    assert.equal(decode(hashOf(good, 2)), null, 'a version 2 link has no job value');
    assert.equal(decode(hashOf(good, 3)), null, 'a version 3 link has no changes');
    // The changes: a bad count, too many, a bad amount or year, one missing
    const withChanges = valuesOf(encode({ ...rows, withdrawalChanges: changes }));
    const countAt = withChanges.length - 5;
    for (const values of [
        withChanges.map((v, i) => (i === countAt ? '6' : v)),
        withChanges.map((v, i) => (i === countAt ? '3' : v)),
        withChanges.map((v, i) => (i === countAt ? 'x' : v)),
        withChanges.map((v, i) => (i === countAt + 1 ? 'x' : v)),
        withChanges.map((v, i) => (i === countAt + 2 ? '' : v)),
        withChanges.slice(0, -1),
    ]) {
        assert.equal(decode(hashOf(values)), null, values.slice(countAt).join('~'));
    }
});

test('a row past the horizon still decodes: the form refuses it', () => {
    const late = { ...pageDefaults, years: 5, moneyArrivals: [{ amount: 1000, years: 30, kind: 'afterTax' }] };
    assert.deepEqual(plain(decode(encode(late))), late);
});

test('the Free defaults need no paid feature', () => {
    assert.deepEqual(plain(featuresNeeded(freeRequest, defaults)), []);
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, moneyArrivals: [] }, defaults)), []);
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, filingStatus: 'married', annualStandardDeduction: 32000 }, defaults)), []);
    // Without /api/me's shares, the split isn't judged
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, initialRothBasis: 1 }, { ...defaults, shares: null })), []);
});

test('each paid input names its feature', () => {
    const cases = [
        [{ enableRothConversions: true }, 'roth-conversions'],
        [{ moneyArrivals: [{ amount: 1, years: 10, kind: 'afterTax' }] }, 'inheritance'],
        [{ moneyArrivals: [{ amount: 0, years: 10, kind: 'afterTax' }, { amount: 0, years: 2, kind: 'afterTax' }, { amount: 5, years: 3, kind: 'taxDeferred' }] }, 'inheritance'],
        [{ annualStandardDeduction: 16001 }, 'standard-deduction'],
        [{ filingStatus: 'married' }, 'standard-deduction'],
        [{ stockReturn: 0.09 }, 'custom-returns'],
        [{ cashStdDev: 0.02 }, 'custom-returns'],
        [{ stockBondCorrelation: 0 }, 'custom-returns'],
        [{ initialRothBasis: 15000, initialRothUnrealizedGain: 5000 }, 'account-basis-split'],
        [{ initialBrokerageBasis: 100000, initialBrokerageUnrealizedGain: 300000 }, 'account-basis-split'],
        [{ annuities: [spia({})] }, 'annuity'],
        [{ annuities: [dia({}), spia({ taxDeferred: true })] }, 'annuity'],
    ];
    for (const [change, feature] of cases) {
        assert.deepEqual(plain(featuresNeeded({ ...freeRequest, ...change }, defaults)), [feature], JSON.stringify(change));
    }
    // Any annuity's COLA
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, annuities: [spia({}), dia({ cola: true })] }, defaults)), ['annuity', 'annuity-cola']);
    // The page's own defaults use Plus inputs: conversions, the inheritance and a basis split of their own
    assert.deepEqual(plain(featuresNeeded(pageDefaults, defaults)), ['roth-conversions', 'inheritance', 'account-basis-split']);
    // Withdrawal changes, any number of them
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, withdrawalChanges: changes.slice(0, 1) }, defaults)), ['graduated-withdrawals']);
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, withdrawalChanges: [] }, defaults)), []);
    // A version 1 link's inheritance is a row like any other
    assert.deepEqual(plain(featuresNeeded(decode(PINNED_V1), defaults)), ['roth-conversions', 'inheritance', 'account-basis-split']);
});
