// Play the game (#190) drives a plan held as the saved inputs file's own `inputs` (inputs-file.js): { shared, runner },
// every value the text a Scenario runner field would hold. This turns that plan into the body the Scenario runner posts
// to /api/run for the same inputs, and a request back into a plan. No DOM and no text; it calculates nothing
// financial. tools/plan-request/plan-request.test.mjs pins it, and a browser test (play-drive.spec.js) requires the game
// and the Scenario runner to post the same request for the same file, so this can't drift from app.js's runRequest().
//
// Loaded after date-fields.js, life-phases.js and annuity-payment.js.
window.PlanRequest = (() => {
    // The runs a game's plan is run through, whatever the file says: the most the Scenario runner takes (and what the
    // Spending Optimizer's hand-off runs), so the five markets are picked from as many as can be
    const ITERATIONS = 99;
    // What a visitor without a feature runs with: the Scenario runner's own Free values (index.html's defaults and
    // data-free-value; the test reads them from there, and PagesTests keeps those equal to the server's)
    const FREE = {
        standardDeduction: { single: '16000', married: '32000' },
        assets: { stockReturn: '8', stockStdDev: '19', bondReturn: '4.5', bondStdDev: '4', cashReturn: '3.5', cashStdDev: '1', stockBondCorrelation: '0.1' },
        arrival: { amount: '0', years: '10', kind: 'afterTax' },
    };
    // One person's monthly Medicare costs (Core's MedicareCosts; index.html's Medicare row holds the same, which the
    // test and PagesTests check): updated every year with them
    const MEDICARE = { partB: 202.90, partD: 38.99, supplement: 190 };
    const MAX_EVENTS = 7;
    const MAX_ANNUITIES = 3;
    const ASSET_FIELDS = ['stockAllocation', 'bondAllocation', 'cashAllocation', 'stockReturn', 'stockStdDev', 'bondReturn', 'bondStdDev', 'cashReturn', 'cashStdDev'];
    const ACCOUNTS = [
        { name: 'roth', basis: 'initialRothBasis', gain: 'initialRothUnrealizedGain', gainShare: (shares) => 1 - shares.rothBasisShare },
        { name: 'brokerage', basis: 'initialBrokerageBasis', gain: 'initialBrokerageUnrealizedGain', gainShare: (shares) => shares.brokerageGainShare },
    ];

    // --- A field's text as the number the Scenario runner reads from it ---

    // inputs.js's parseNumber
    const number = (text) => {
        const stripped = String(text).replace(/,/g, '');
        return stripped === '' ? NaN : Number(stripped);
    };
    // A money field is filled through formatWithCommas, which keeps two decimals
    const money = (text) => {
        const value = number(text);
        return Number.isFinite(value) ? Number(value.toLocaleString('en-US', { maximumFractionDigits: 2, useGrouping: false })) : NaN;
    };
    // A number field holds only a number; anything else leaves it empty, which reads as 0
    const numberField = (text) => (/^-?(\d+|\d*\.\d+)([eE][+-]?\d+)?$/.test(text) ? Number(text) : 0);
    // A date field holds only a real date; anything else leaves it empty
    function dateField(text) {
        if (typeof text !== 'string' || !/^\d{4,6}-\d{2}-\d{2}$/.test(text)) return '';
        const [y, m, d] = text.split('-').map(Number);
        const date = new Date(Date.UTC(2000, m - 1, d));
        date.setUTCFullYear(y);
        return y > 0 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? text : '';
    }
    const cents = (value) => Math.round(value * 100) / 100;
    const sameValue = (a, b) => a === b || (a !== '' && b !== '' && number(a) === number(b));

    const complete = (inputs) => !!inputs?.runner;

    // --- A tier's limits: what the Scenario runner's locked inputs would hold ---

    // The plan as a visitor may run it, and the kinds of input that changed (saved-inputs.js's names, for the note).
    // me: { can(feature), freeDefaults } (paywall.js's Paywall.can and Paywall.me.freeDefaults).
    function limit(inputs, { can, freeDefaults }) {
        const shared = { ...inputs.shared };
        const changed = [];
        const note = (kind) => { if (!changed.includes(kind)) changed.push(kind); };

        if (!can('standard-deduction')) {
            const free = FREE.standardDeduction[shared.filingStatus === 'married' ? 'married' : 'single'];
            if (!sameValue(free, shared.standardDeduction)) note('standardDeduction');
            shared.standardDeduction = free;
        }
        if (!can('account-basis-split') && freeDefaults) {
            ACCOUNTS.forEach((account) => {
                const saved = shared[account.name];
                const of = (text) => number(text) || 0;
                const empty = saved.basis === '' && saved.gain === '';
                const totalText = saved.total ?? (empty ? '' : String(cents(of(saved.basis) + of(saved.gain))));
                const total = money(totalText) || 0;
                const gain = cents(total * account.gainShare(freeDefaults));
                const basis = cents(total - gain);
                if (basis !== of(saved.basis) || gain !== of(saved.gain)) note('accountSplit');
                shared[account.name] = { basis: String(basis), gain: String(gain), total: totalText };
            });
        }
        if (!can('roth-conversions')) {
            if (shared.allowRothConversions) note('rothConversions');
            shared.allowRothConversions = false;
        }
        if (!can('custom-returns')) {
            const assets = { ...shared.assets };
            Object.entries(FREE.assets).forEach(([name, free]) => {
                if (!sameValue(free, assets[name])) note('assetReturns');
                assets[name] = free;
            });
            shared.assets = assets;
        }
        if (!can('inheritance')) {
            if (shared.moneyArriving.some((arrival) => number(arrival.amount) > 0)) note('moneyArriving');
            shared.moneyArriving = [{ ...FREE.arrival }];
        }
        if (!can('graduated-withdrawals')) {
            if (shared.events.length > 0) note('events');
            shared.events = [];
        }
        const limited = { ...inputs, shared };
        if (inputs.runner) {
            const runner = { ...inputs.runner };
            if (!can('annuity')) {
                if (runner.annuities.length > 0) note('annuities');
                runner.annuities = [];
            } else if (!can('annuity-cola')) {
                if (runner.annuities.some((annuity) => annuity.cola)) note('annuityCola');
                runner.annuities = runner.annuities.map((annuity) => ({ ...annuity, cola: false }));
            }
            limited.runner = runner;
        }
        // In saved-inputs.js's order
        const order = ['assetReturns', 'accountSplit', 'rothConversions', 'moneyArriving', 'standardDeduction', 'events', 'annuities', 'annuityCola'];
        return { inputs: limited, changed: order.filter((kind) => changed.includes(kind)) };
    }

    // --- The plan's facts ---

    // The plan's whole years (inputs.js's planYears), or null
    function planYears(shared) {
        const birthdate = dateField(shared.birthdate);
        const start = dateField(shared.balancesAsOf);
        const range = window.DateFields.planAgeRange(birthdate, start);
        const text = /^-?(\d+|\d*\.\d+)([eE][+-]?\d+)?$/.test(shared.planThroughAge) ? shared.planThroughAge : '';
        const age = Number(text);
        if (!range || text === '' || !Number.isInteger(age) || age < range.low || age > range.high) return null;
        return window.DateFields.yearsToAge(birthdate, start, age);
    }

    // The two phase ages (spending-events.js's checkAges): the entered ones when they're right, else the page's own
    function phaseAges(shared) {
        const { DEFAULT_AGES, ageRange } = window.LifePhases;
        const names = ['slowGoAge', 'laterLifeAge'];
        const values = names.map((name) => (/^\d{1,3}$/.test(String(shared.lifePhases?.[name] ?? '').trim()) ? Number(shared.lifePhases[name]) : NaN));
        if (values.some(Number.isNaN)) return { ...DEFAULT_AGES };
        const range = ageRange({ birthdate: dateField(shared.birthdate), planStart: dateField(shared.balancesAsOf), years: planYears(shared) });
        const outside = range && values.some((value, i) => value !== DEFAULT_AGES[names[i]] && (value < range.low || value > range.high));
        if (outside || values[0] >= values[1]) return { ...DEFAULT_AGES };
        return { slowGoAge: values[0], laterLifeAge: values[1] };
    }

    // The events as the requests take them (spending-events.js's read)
    function eventsOf(shared, ages, medicare) {
        const birthdate = dateField(shared.birthdate);
        const people = shared.filingStatus === 'married' ? 2 : 1;
        return shared.events.slice(0, MAX_EVENTS).map((event) => {
            const { kind, futureDollars } = event;
            if (kind === 'medicare') {
                const costs = event.costs !== undefined ? money(event.costs) : window.LifePhases.medicareEstimate(medicare, people).total;
                return { kind, date: window.LifePhases.medicareDate(birthdate), premium: money(event.premium), costs, futureDollars };
            }
            // A Later-life care event that still follows the tab's age stands on that birthday
            const followed = kind === 'care' && event.followsAge
                ? window.LifePhases.careDate({ birthdate, planStart: dateField(shared.balancesAsOf), laterLifeAge: ages.laterLifeAge })
                : null;
            const request = { kind, date: followed ?? dateField(event.date), monthlyChange: money(event.monthlyChange), futureDollars };
            return kind === 'other' ? { ...request, name: event.name.trim() } : request;
        });
    }

    // What an annuity's rate is asked by, as the Scenario runner asks (app.js's annuityRateKey), or null while its dates
    // aren't known
    function rateKey(annuity, birthdate, can) {
        const { isPlausible } = window.DateFields;
        const bought = dateField(annuity.purchaseDate);
        if (!isPlausible(birthdate) || !isPlausible(bought)) return null;
        let wait = 0;
        if (annuity.type === 'dia') {
            const start = dateField(annuity.startDate);
            if (!isPlausible(start)) return null;
            wait = window.AnnuityPayment.waitMonths(bought, start);
        }
        return {
            age: window.AnnuityPayment.age(birthdate, bought).toFixed(4),
            sex: can('annuity-gender') ? annuity.rateSex ?? 'male' : 'male',
            wait,
        };
    }

    // --- To a request ---

    // The body of POST /api/run for a plan: { request, phaseAges }, or { failed: 'incomplete' } for a plan without the
    // Scenario runner's own part, or { failed: 'rate' } when an annuity's rate couldn't be had.
    //   can    (feature) => whether the visitor may use it; the plan is expected to be within the tier already (limit)
    //   rate   async ({ age, sex, wait }) => /api/spia-rate's answer, or null when it can't be had
    async function toRequest(inputs, { can, rate, medicare = MEDICARE }) {
        if (!complete(inputs)) return { failed: 'incomplete' };
        const { shared, runner } = inputs;
        const birthdate = dateField(shared.birthdate);
        const ages = phaseAges(shared);
        const pay = money(shared.job.monthlyPay) || 0;

        const annuities = [];
        for (const annuity of runner.annuities.slice(0, MAX_ANNUITIES)) {
            const investment = money(annuity.price);
            let monthlyAmount = NaN;
            if (annuity.ownQuote) {
                monthlyAmount = money(annuity.monthlyPayment);
            } else {
                const key = rateKey(annuity, birthdate, can);
                if (key) {
                    const found = await rate(key);
                    if (!found) return { failed: 'rate' };
                    monthlyAmount = window.AnnuityPayment.monthly(found.monthlyPer100k, investment, annuity.cola) ?? NaN;
                }
            }
            const start = annuity.type === 'dia' ? dateField(annuity.startDate) : '';
            annuities.push({
                monthlyAmount,
                investment,
                type: annuity.type,
                startDate: start || null,
                cola: annuity.cola,
                paidWith: annuity.paidWith,
                purchaseDate: dateField(annuity.purchaseDate) || null,
            });
        }

        const mix = { stockBondCorrelation: numberField(shared.assets.stockBondCorrelation) };
        ASSET_FIELDS.forEach((name) => { mix[name] = numberField(shared.assets[name]) / 100; });

        const request = {
            years: planYears(shared) ?? 0,
            iterations: ITERATIONS,
            // Entered per month; the model and API work in annual amounts
            withdrawal: money(runner.monthlySpending) * 12,
            spendingEvents: eventsOf(shared, ages, medicare),
            birthdate,
            retirementDate: dateField(shared.balancesAsOf),
            initialTaxableBalance: money(shared.taxDeferred),
            initialRothBasis: money(shared.roth.basis),
            initialRothUnrealizedGain: money(shared.roth.gain),
            initialBrokerageBasis: money(shared.brokerage.basis),
            initialBrokerageUnrealizedGain: money(shared.brokerage.gain),
            moneyArrivals: shared.moneyArriving.map((arrival) => ({
                amount: money(arrival.amount), years: numberField(arrival.years), kind: arrival.kind === 'taxDeferred' ? 'taxDeferred' : 'afterTax',
            })),
            employment: pay > 0
                ? { monthlyGross: pay, startDate: dateField(shared.job.startDate) || null, endDate: dateField(shared.job.lastDay) || null }
                : null,
            socialSecurityStartDate: dateField(runner.socialSecurity.startDate),
            socialSecurityMonthlyAmount: money(runner.socialSecurity.monthlyAmount),
            annualStandardDeduction: money(shared.standardDeduction),
            filingStatus: shared.filingStatus === 'married' ? 'married' : 'single',
            enableRothConversions: shared.allowRothConversions,
            annuities,
            ...mix,
        };
        return { request, phaseAges: ages };
    }

    // --- And back: a request as a plan ---

    const close = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
    // The text a field would hold for a number: the plan's own text while it still says the same, so "8000.00" stays
    const keep = (text, value, read = number) => {
        if (text !== undefined && close(read(text), value)) return text;
        return Number.isFinite(value) ? String(Number(value.toFixed(4))) : '';
    };

    // The plan a request describes. A request can't hold everything a plan does (the phase ages, whether a date follows
    // an age, whose quote a payment is, a job's dates without pay), so those come from `base`, the plan it started as.
    function toInputs(request, base, { medicare = MEDICARE } = {}) {
        const from = base.shared;
        const own = base.runner ?? {};
        const birthdate = request.birthdate ?? '';
        const start = request.retirementDate ?? '';
        const account = (saved, basis, gain) => ({
            basis: keep(saved.basis, basis), gain: keep(saved.gain, gain),
            ...(saved.total !== undefined ? { total: keep(saved.total, basis + gain) } : {}),
        });
        const arrivals = (request.moneyArrivals ?? []).map((arrival, i) => ({
            amount: keep(from.moneyArriving[i]?.amount, arrival.amount),
            years: keep(from.moneyArriving[i]?.years, arrival.years),
            kind: arrival.kind === 'taxDeferred' ? 'taxDeferred' : 'afterTax',
        }));
        const age = window.DateFields.ageAfterYears(birthdate, start, request.years);
        const ages = phaseAges(from);
        const people = request.filingStatus === 'married' ? 2 : 1;

        const shared = {
            balancesAsOf: start,
            birthdate,
            filingStatus: request.filingStatus === 'married' ? 'married' : 'single',
            planThroughAge: age === null ? from.planThroughAge : keep(from.planThroughAge, age),
            assets: {
                ...Object.fromEntries(ASSET_FIELDS.map((name) => [name, keep(from.assets[name], request[name] * 100, Number)])),
                stockBondCorrelation: keep(from.assets.stockBondCorrelation, request.stockBondCorrelation, Number),
            },
            taxDeferred: keep(from.taxDeferred, request.initialTaxableBalance),
            roth: account(from.roth, request.initialRothBasis, request.initialRothUnrealizedGain),
            brokerage: account(from.brokerage, request.initialBrokerageBasis, request.initialBrokerageUnrealizedGain),
            allowRothConversions: !!request.enableRothConversions,
            moneyArriving: arrivals.length > 0 ? arrivals : [{ amount: '0', years: '0', kind: 'afterTax' }],
            job: request.employment
                ? {
                    monthlyPay: keep(from.job.monthlyPay, request.employment.monthlyGross),
                    startDate: request.employment.startDate ?? '',
                    lastDay: request.employment.endDate ?? '',
                }
                : { ...from.job, monthlyPay: (number(from.job.monthlyPay) || 0) > 0 ? '0' : from.job.monthlyPay },
            standardDeduction: keep(from.standardDeduction, request.annualStandardDeduction),
            lifePhases: { ...from.lifePhases },
            events: (request.spendingEvents ?? []).map((event, i) => {
                const saved = from.events[i]?.kind === event.kind ? from.events[i] : {};
                const { kind, futureDollars } = event;
                if (kind === 'medicare') {
                    const estimated = window.LifePhases.medicareEstimate(medicare, people).total;
                    const ownCosts = saved.costs !== undefined || event.costs !== estimated;
                    return { kind, premium: keep(saved.premium, event.premium), ...(ownCosts ? { costs: keep(saved.costs, event.costs) } : {}), futureDollars };
                }
                const change = keep(saved.monthlyChange, event.monthlyChange);
                if (kind === 'care') {
                    const followed = window.LifePhases.careDate({ birthdate, planStart: start, laterLifeAge: ages.laterLifeAge });
                    return { kind, date: event.date, monthlyChange: change, futureDollars, followsAge: !!saved.followsAge && event.date === followed };
                }
                return { kind, ...(kind === 'other' ? { name: saved.name?.trim() === event.name ? saved.name : event.name ?? '' } : {}), date: event.date, monthlyChange: change, futureDollars };
            }),
        };

        const runner = {
            monthlySpending: keep(own.monthlySpending, request.withdrawal / 12),
            iterations: own.iterations ?? String(ITERATIONS),
            socialSecurity: {
                startDate: request.socialSecurityStartDate ?? '',
                monthlyAmount: keep(own.socialSecurity?.monthlyAmount, request.socialSecurityMonthlyAmount),
            },
            annuities: (request.annuities ?? []).map((annuity, i) => {
                const saved = own.annuities?.[i];
                // One the plan didn't hold keeps its payment as its own quote, so it runs as it was driven
                const ownQuote = saved ? saved.ownQuote : true;
                return {
                    type: annuity.type === 'dia' ? 'dia' : 'spia',
                    price: keep(saved?.price, annuity.investment),
                    paidWith: annuity.paidWith === 'afterTax' ? 'afterTax' : 'taxDeferred',
                    purchaseDate: annuity.purchaseDate ?? '',
                    ...(annuity.type === 'dia' ? { startDate: annuity.startDate ?? '' } : {}),
                    cola: !!annuity.cola,
                    ownQuote,
                    ...(ownQuote ? { monthlyPayment: keep(saved?.monthlyPayment, annuity.monthlyAmount) } : {}),
                    ...(saved?.rateSex ? { rateSex: saved.rateSex } : {}),
                };
            }),
        };
        return { shared, runner };
    }

    return { ITERATIONS, FREE, MEDICARE, complete, limit, toRequest, toInputs, planYears, phaseAges };
})();
