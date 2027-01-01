// Checks the Scenario runner's shared links (wwwroot/scenario-link.js; run by ci.yml: node --test): a request survives
// the round trip, a damaged link is refused whole, each version's order never drifts (version 1 links still open, as
// one row each, version 1 and 2 links with no job, and versions 1 to 4 with no events), and the paid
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
const { encode, decode, featuresNeeded } = context.window.ScenarioLink;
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
    spendingEvents: [],
    // Not part of a request: encode takes them beside it, and decode gives them with it
    phaseAges: { slowGoAge: 75, laterLifeAge: 85 },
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

// Every annuity is a purchase: with Tax Deferred money by default, on the plan start date
const spia = (annuity) => ({
    monthlyAmount: 2600, investment: 400000, type: 'spia', startDate: null, cola: false, paidWith: 'taxDeferred', purchaseDate: '2027-01-01', ...annuity,
});
const dia = (annuity) => spia({ type: 'dia', startDate: '2029-03-15', ...annuity });
const withAnnuities = (...annuities) => ({ ...pageDefaults, annuities });

// Two arrivals of both kinds and two annuities: one bought with Tax Deferred money, one with after-tax money
const rows = {
    ...pageDefaults,
    moneyArrivals: [{ amount: 1000000, years: 10, kind: 'afterTax' }, { amount: 350000, years: 4, kind: 'taxDeferred' }],
    annuities: [
        spia({}),
        dia({ monthlyAmount: 1800.5, investment: 250000, cola: true, paidWith: 'afterTax', purchaseDate: '2028-06-01' }),
    ],
};
// rows as the links pinned before #159 open: their first annuity was already owned, so it's left out, and the second,
// bought with Brokerage money, is bought with after-tax money
const oldRows = { ...rows, annuities: [rows.annuities[1]] };

const toBase64Url = (text) => btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
// Rebuilds a hash of a version from its values, so a test can damage one
const hashOf = (values, version = 6) => `s=${version}.${toBase64Url(values.join('~'))}`;
const valuesOf = (hash) => atob(hash.slice(4).replaceAll('-', '+').replaceAll('_', '/')).split('~');

// The version-1 link of the page's defaults, made before version 2 (pinned: its order never changes)
const PINNED_V1 = 's=1.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xMDAwMDAwfjEwfjE2MDAwfjYwfjMwfjEwfjh-MTl-NC41fjR-My41fjF-MC4xfjA';
// The version-3 link of rows with a job, written before #159 (pinned: its order never changes)
const PINNED_V3 = 's=3.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-b35-MTgwMC41fjI1MDAwMH5kfjIwMjkwMzE1fjB-MX4yfmJ-MjAyODA2MDF-OTUwMH4yMDI3MDEwMX4yMDMxMDYzMA';
// One event of each kind; the name holds what a link must escape
const events = [
    { kind: 'mortgage', date: '2036-05-01', monthlyChange: -500, futureDollars: true },
    { kind: 'medicare', date: '2034-07-01', premium: 1400, costs: 432, futureDollars: false },
    { kind: 'other', date: '2030-01-01', monthlyChange: 300.5, name: 'Año ~ viajes ✈️', futureDollars: false },
];
// The version-4 link of rows with a job and the two changes, written before #159: owned and Brokerage letters (pinned)
const PINNED_V4_OLD = 's=4.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-b35-MTgwMC41fjI1MDAwMH5kfjIwMjkwMzE1fjB-MX4yfmJ-MjAyODA2MDF-OTUwMH4yMDI3MDEwMX4yMDMxMDYzMH4yfjY1MDB-MTV-ODAwMH41';
// The version-4 link of rows with a job and two spending changes as written from #159 to #167 (pinned: its order never changes)
const PINNED_V4 = 's=4.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-dH4yMDI3MDEwMX4xODAwLjV-MjUwMDAwfmR-MjAyOTAzMTV-MH4xfjJ-YX4yMDI4MDYwMX45NTAwfjIwMjcwMTAxfjIwMzEwNjMwfjJ-NjUwMH4xNX44MDAwfjU';
// The version-5 link of rows with a job, ages 72 and 88 and the events (pinned: its order never changes)
const PINNED_V5 = 's=5.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-dH4yMDI3MDEwMX4xODAwLjV-MjUwMDAwfmR-MjAyOTAzMTV-MH4xfjJ-YX4yMDI4MDYwMX45NTAwfjIwMjcwMTAxfjIwMzEwNjMwfjcyfjg4fjN-bX4yMDM2MDUwMX4xfi01MDB-ZH4yMDM0MDcwMX4wfjE0MDB-NDMyfm9-MjAzMDAxMDF-MH4zMDAuNX5BJUMzJUIxbyUyMCU3RSUyMHZpYWplcyUyMCVFMiU5QyU4OCVFRiVCOCU4Rg';
// The version-6 link of rows with a job, ages 72 and 88, the events and later-life care (pinned: its order never changes)
const PINNED_V6 = 's=6.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-dH4yMDI3MDEwMX4xODAwLjV-MjUwMDAwfmR-MjAyOTAzMTV-MH4xfjJ-YX4yMDI4MDYwMX45NTAwfjIwMjcwMTAxfjIwMzEwNjMwfjcyfjg4fjR-bX4yMDM2MDUwMX4xfi01MDB-ZH4yMDM0MDcwMX4wfjE0MDB-NDMyfm9-MjAzMDAxMDF-MH4zMDAuNX5BJUMzJUIxbyUyMCU3RSUyMHZpYWplcyUyMCVFMiU5QyU4OCVFRiVCOCU4Rn5jfjIwNTQwNzA3fjF-MTAwMA';
// Version 1 with its annuity: the flag set and the annuity's values after it
const v1WithAnnuity = (annuityValues) => hashOf([...valuesOf(PINNED_V1).slice(0, -1), '1', ...annuityValues], 1);

test('a request survives the round trip, with 0 to 3 arrivals and 0 to 3 annuities', () => {
    const arrivals = [{ amount: 1000000, years: 10, kind: 'afterTax' }, { amount: 350000, years: 4, kind: 'taxDeferred' }, { amount: 0, years: 0, kind: 'afterTax' }];
    const annuities = [
        spia({}),
        dia({ paidWith: 'afterTax', purchaseDate: '2028-01-01' }),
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
        ...[1, 2, 3].map((n) => ({ ...pageDefaults, spendingEvents: events.slice(0, n) })),
        { ...pageDefaults, spendingEvents: Array.from({ length: 7 }, (_, i) => ({ ...events[2], name: `Event ${i}` })) },
        { ...rows, employment: job, spendingEvents: events },
    ]) {
        assert.deepEqual(plain(decode(encode(request))), request);
        assert.deepEqual(plain(decode(`#${encode(request)}`)), request);
    }
});

test('a link writes version 6', () => {
    assert.match(encode(pageDefaults), /^s=6\.[A-Za-z0-9_-]+$/);
});

test('the phase ages and events follow the job: a count, then each one by its kind', () => {
    assert.deepEqual(valuesOf(encode(pageDefaults)).slice(-3), ['75', '85', '0']);
    assert.deepEqual(valuesOf(encode({ ...pageDefaults, spendingEvents: events.slice(0, 2) })).slice(-12),
        ['75', '85', '2', 'm', '20360501', '1', '-500', 'd', '20340701', '0', '1400', '432']);
    const other = valuesOf(encode({ ...pageDefaults, spendingEvents: [events[2]] })).slice(-5);
    assert.deepEqual(other.slice(0, 4), ['o', '20300101', '0', '300.5']);
    assert.match(other[4], /^[\x21-\x7D]+$/, 'a name is escaped, ~ included');
    // A request without the field at all has none
    const { spendingEvents, ...older } = pageDefaults;
    assert.deepEqual(plain(decode(encode(older))), pageDefaults);
});

test('a link keeps the phase ages it was given', () => {
    const phaseAges = { slowGoAge: 72, laterLifeAge: 88 };
    assert.deepEqual(plain(decode(encode(pageDefaults, phaseAges))), { ...pageDefaults, phaseAges });
});

test('a version 5 link still opens the same scenario', () => {
    const phaseAges = { slowGoAge: 72, laterLifeAge: 88 };
    assert.deepEqual(plain(decode(PINNED_V5)), { ...rows, employment: job, spendingEvents: events, phaseAges });
});

// Later-life care (#189), as the page adds it
const care = { kind: 'care', date: '2054-07-07', monthlyChange: 1000, futureDollars: true };

test('version 6 keeps its order: a link made today still opens the same scenario', () => {
    const phaseAges = { slowGoAge: 72, laterLifeAge: 88 };
    const scenario = { ...rows, employment: job, spendingEvents: [...events, care], phaseAges };
    assert.equal(encode(scenario, phaseAges), PINNED_V6);
    assert.deepEqual(plain(decode(PINNED_V6)), scenario);
});

test('later-life care is an event of its own kind, with its monthly change, once at most', () => {
    const link = encode({ ...pageDefaults, spendingEvents: [care] });
    assert.deepEqual(valuesOf(link).slice(-5), ['1', 'c', '20540707', '1', '1000']);
    assert.deepEqual(plain(decode(link)).spendingEvents, [care]);
    assert.equal(decode(encode({ ...pageDefaults, spendingEvents: [care, care] })), null);
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, spendingEvents: [care] }, defaults)), ['graduated-withdrawals']);
});

test('a name cut inside an emoji still makes a link', () => {
    const opened = plain(decode(encode({ ...pageDefaults, spendingEvents: [{ ...events[2], name: 'Trip \uD83D' }] })));
    assert.equal(opened.spendingEvents[0].name, 'Trip \uFFFD');
});

test('a version 4 link still opens, its spending changes left out', () => {
    assert.deepEqual(plain(decode(PINNED_V4)), { ...rows, employment: job });
    // One written before #159 opens without its owned annuity, its Brokerage purchase bought with after-tax money
    assert.deepEqual(plain(decode(PINNED_V4_OLD)), { ...oldRows, employment: job });
    // The changes are still checked: a bad count, too many, a bad amount or year, one missing
    const values = valuesOf(PINNED_V4);
    const countAt = values.length - 5;
    for (const bad of [
        values.map((v, i) => (i === countAt ? '6' : v)),
        values.map((v, i) => (i === countAt ? '3' : v)),
        values.map((v, i) => (i === countAt + 1 ? 'x' : v)),
        values.map((v, i) => (i === countAt + 2 ? '' : v)),
        values.slice(0, -1),
    ]) {
        assert.equal(decode(hashOf(bad, 4)), null, bad.slice(countAt).join('~'));
    }
});

test('a job with no pay writes no dates, and opens as no job', () => {
    for (const employment of [null, { ...job, monthlyGross: 0 }, { monthlyGross: 0, startDate: '', endDate: '' }]) {
        const values = valuesOf(encode({ ...pageDefaults, employment }));
        assert.equal(values.at(-4), '0');
        assert.equal(values.length, valuesOf(encode(pageDefaults)).length);
        assert.equal(plain(decode(encode({ ...pageDefaults, employment }))).employment, null);
    }
    // A request without the field at all is no job too
    const { employment, ...older } = pageDefaults;
    assert.deepEqual(plain(decode(encode(older))), pageDefaults);
    // With pay: the pay, then the dates
    assert.deepEqual(valuesOf(encode({ ...pageDefaults, employment: job })).slice(-6, -3), ['9500', '20270101', '20310630']);
});

test('a version 3 link still opens, with no events', () => {
    assert.deepEqual(plain(decode(PINNED_V3)), { ...oldRows, employment: job });
    // It's version 4's link without the changes
    assert.deepEqual(valuesOf(PINNED_V3), valuesOf(PINNED_V4_OLD).slice(0, -5));
});

test('a version 2 link still opens, with no job', () => {
    const pinned = 's=2.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-b35-MTgwMC41fjI1MDAwMH5kfjIwMjkwMzE1fjB-MX4yfmJ-MjAyODA2MDE';
    assert.deepEqual(plain(decode(pinned)), oldRows);
    assert.equal(plain(decode(pinned)).employment, null);
    assert.deepEqual(plain(decode(pinned)).spendingEvents, []);
});

test('a version 1 link still opens: its inheritance as one row, its annuity (already owned) left out', () => {
    assert.deepEqual(plain(decode(PINNED_V1)), pageDefaults);
    // Without an inheritance: no rows
    const noInheritance = hashOf(valuesOf(PINNED_V1).map((v, i) => (i === 14 ? '0' : v)), 1);
    assert.deepEqual(plain(decode(noInheritance)).moneyArrivals, []);
    // Its annuity was one already owned: read, checked and left out
    assert.deepEqual(plain(decode(v1WithAnnuity(['2600', '400000', 'd', '20290315', '1', '1', '3']))), pageDefaults);
    assert.deepEqual(plain(decode(v1WithAnnuity(['2600', '400000', 's', '', '0', '0', '2']))), pageDefaults);
    // Damaged version 1 links are still refused whole
    assert.equal(decode(v1WithAnnuity(['2600', '400000', 'd', '', '1', '1', '2'])), null, 'a DIA needs its start date');
    assert.equal(decode(v1WithAnnuity(['2600', '400000', 's', '', '0', '0'])), null, 'an annuity value missing');
    assert.equal(decode(hashOf([...valuesOf(PINNED_V1).slice(0, -1), '1'], 1)), null, 'an annuity flagged but not there');
    assert.equal(decode(hashOf(valuesOf(PINNED_V1).slice(0, -1), 1)), null, 'a value missing');
});

test('the COLA has one rate: a link writes 2%, and any number still opens, at 2%', () => {
    // The rate is the seventh value from the end, before what paid, the purchase date, the job's 0, the phase ages and the events' 0
    const values = valuesOf(encode(withAnnuities(spia({ cola: true }))));
    assert.equal(values.at(-7), '2');
    assert.deepEqual(plain(decode(hashOf(values.map((v, i, all) => (i === all.length - 7 ? '3' : v))))), withAnnuities(spia({ cola: true })));
    assert.equal(decode(hashOf(values.map((v, i, all) => (i === all.length - 7 ? 'x' : v)))), null);
});

test('a SPIA leaves out the start date it does not use', () => {
    const values = valuesOf(encode(withAnnuities(spia({ startDate: '2030-01-01' }))));
    assert.equal(values.at(-10), '');
});

test('every annuity is bought with Tax Deferred or after-tax money, on its purchase date', () => {
    for (const [paidWith, letter] of [['taxDeferred', 't'], ['afterTax', 'a']]) {
        const annuity = spia({ paidWith, purchaseDate: '2031-07-01' });
        const values = valuesOf(encode(withAnnuities(annuity)));
        assert.equal(values.at(-6), letter, paidWith);
        assert.equal(values.at(-5), '20310701', paidWith);
        // The old tax-deferred flag still has its place: whether Tax Deferred money pays
        assert.equal(values.at(-9), paidWith === 'taxDeferred' ? '1' : '0', paidWith);
        assert.deepEqual(plain(decode(encode(withAnnuities(annuity)))), withAnnuities(annuity));
    }
    // Brokerage and Roth are after-tax money; a request without paidWith, or with anything else, is Tax Deferred money
    for (const [paidWith, opened] of [['brokerage', 'afterTax'], ['roth', 'afterTax'], [undefined, 'taxDeferred'], ['owned', 'taxDeferred']]) {
        const annuity = spia({ paidWith, purchaseDate: '2031-07-01' });
        assert.deepEqual(plain(decode(encode(withAnnuities(annuity)))).annuities, [spia({ paidWith: opened, purchaseDate: '2031-07-01' })], String(paidWith));
    }
    // An unknown letter or a bad date is refused whole
    const values = valuesOf(encode(withAnnuities(spia({ paidWith: 'afterTax', purchaseDate: '2031-07-01' }))));
    assert.equal(decode(hashOf(values.map((v, i, all) => (i === all.length - 6 ? 'x' : v)))), null);
    assert.equal(decode(hashOf(values.map((v, i, all) => (i === all.length - 5 ? '20310231' : v)))), null);
});

// A link written before #159, of rows with its annuity paid with `letter` and the purchase date `date` (yyyymmdd, or ''),
// as version 2, 3 or 4
function olderLink(annuity, letter, date, version) {
    // Without the phase ages: no job's 0, then no changes' (or events') 0
    const values = valuesOf(encode({ ...rows, annuities: [annuity] })).toSpliced(-3, 2);
    const job = values.length - 2;
    values[job - 2] = letter;
    values[job - 1] = date;
    return hashOf(values.slice(0, version === 2 ? job : version === 3 ? job + 1 : values.length), version);
}

test('an older link\'s Brokerage or Roth purchase opens as after-tax money; one already owned or paid with money arriving is left out', () => {
    const level = spia({ monthlyAmount: 2100, investment: 300000 });
    const colaDia = dia({ monthlyAmount: 1800.5, investment: 250000, cola: true });
    for (const version of [2, 3, 4]) {
        for (const annuity of [level, colaDia]) {
            for (const letter of ['b', 'r']) {
                assert.deepEqual(plain(decode(olderLink(annuity, letter, '20300101', version))).annuities,
                    [{ ...annuity, paidWith: 'afterTax', purchaseDate: '2030-01-01' }], `v${version} ${letter}`);
            }
            for (const letter of ['o', '1', '2', '3']) {
                const opened = plain(decode(olderLink(annuity, letter, '', version)));
                assert.deepEqual(opened.annuities, [], `v${version} ${letter}`);
                // The rest of the scenario is unchanged, its rows keeping their amounts
                assert.deepEqual(opened.moneyArrivals, rows.moneyArrivals);
            }
        }
    }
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
        '', '#', 's=2.', 's=7.' + encode(pageDefaults).slice(4), 'x=2.' + encode(pageDefaults).slice(4), 's=2.not*base64',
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
    const jobAt = withJob.length - 6;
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
    // A version 2 link is read without one, and a version 3 link without what follows it
    assert.equal(decode(hashOf(good, 2)), null, 'a version 2 link has no job value');
    assert.equal(decode(hashOf(good, 3)), null, 'a version 3 link has nothing after the job');
    // The phase ages and events: a bad age or count, an unknown kind, a bad date, flag, amount or name, one missing
    const withEvents = valuesOf(encode({ ...rows, spendingEvents: events }));
    const countAt = withEvents.length - 15;
    assert.equal(withEvents[countAt], '3');
    for (const [offset, value] of [[-2, 'x'], [-1, ''], [0, '8'], [0, '2'], [0, '4'], [0, 'x'], [1, 'z'], [2, '20360231'], [3, '2'], [4, 'x'],
        [8, ''], [9, 'x'], [14, ''], [14, '%E0%A4%A'], [14, 'x'.repeat(41)]]) {
        assert.equal(decode(hashOf(withEvents.map((v, i) => (i === countAt + offset ? value : v)))), null, `${offset}: ${value}`);
    }
    assert.equal(decode(hashOf(withEvents.slice(0, -1))), null);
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
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, spendingEvents: events.slice(0, 1) }, defaults)), ['graduated-withdrawals']);
    assert.deepEqual(plain(featuresNeeded({ ...freeRequest, spendingEvents: [] }, defaults)), []);
    // A version 1 link's inheritance is a row like any other
    assert.deepEqual(plain(featuresNeeded(decode(PINNED_V1), defaults)), ['roth-conversions', 'inheritance', 'account-basis-split']);
});
