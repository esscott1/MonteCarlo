// A Scenario runner link (Share scenario): the inputs of a run, as /api/run takes them, packed into the page's hash -
// index.html#s=6.<base64url> - so the link holds every number and nothing is stored. The values only, no field names,
// joined by ~ in a version's fixed order. A version's order never changes: a new input means a new version beside it,
// which old links still decode with. Version 6 (written now) is version 5 with one more kind of event, later-life care
// (#189, once at most). Version 5 (read only): version 3's values, then the Life Phases tab: its two phase
// ages (names for the page to show: they change no result) and its events, a count (0 to 7), then each one's kind (EVENT_KINDS), date,
// future dollars and own values. Version 4 (read only): version 3's values, then the spending changes events replaced (a
// count, 0 to 5, then each one's OLD_CHANGE_FIELDS), which are checked and left out. Version 3 (read
// only): version 2's values, then the job - its gross monthly pay, and when that's above 0 its start and end dates
// (EMPLOYMENT_FIELDS). Versions 1 to 4 open with the page's own ages and no events. Version 2 (read only): FIELDS, then the
// money-arriving rows (a count, then each row's ARRIVAL_FIELDS) and the annuities (a count, then each one's
// ANNUITY_FIELDS); it opens with no job. Version 1 (read only): one inheritance among its fields and an annuity whose
// values follow when it's included; it opens as one row of each, with no job.
// Every annuity is a purchase with Tax Deferred money ('t') or after-tax money ('a') on its purchase date. Older links'
// Brokerage ('b') and Roth ('r') open as after-tax money; an annuity already owned ('o', and every version 1 annuity) or
// paid with a money-arriving row ('1'-'3') is left out (#159). A link never writes those now.
// Also which paid features a link's inputs use (mirroring FreeTier.LockedInputs/LockedAnnuity and SplitAccounts), so
// app.js can send a visitor without them to the access page first. No page text here; app.js says what happened.
window.ScenarioLink = (function () {
    const VERSION = '6';
    const MAX_ROWS = 3;

    // [request field, how it's written]: num as is, monthly the annual amount ÷ 12 (as the page shows it), pct a fraction
    // as a percent, date yyyymmdd, bool 0/1, and the enums by their first letter. cola is the COLA's rate, from when
    // there was a choice: always written 2 (the one rate now) and read as any number, but left out of the request.
    const FIELDS = [
        ['years', 'num'], ['iterations', 'num'], ['withdrawal', 'monthly'], ['birthdate', 'date'], ['retirementDate', 'date'],
        ['filingStatus', { single: 's', married: 'm' }],
        ['initialTaxableBalance', 'num'], ['initialRothBasis', 'num'], ['initialRothUnrealizedGain', 'num'],
        ['initialBrokerageBasis', 'num'], ['initialBrokerageUnrealizedGain', 'num'], ['enableRothConversions', 'bool'],
        ['socialSecurityMonthlyAmount', 'num'], ['socialSecurityStartDate', 'date'],
        ['annualStandardDeduction', 'num'],
        ['stockAllocation', 'pct'], ['bondAllocation', 'pct'], ['cashAllocation', 'pct'],
        ['stockReturn', 'pct'], ['stockStdDev', 'pct'], ['bondReturn', 'pct'], ['bondStdDev', 'pct'],
        ['cashReturn', 'pct'], ['cashStdDev', 'pct'], ['stockBondCorrelation', 'num'],
    ];
    const ARRIVAL_FIELDS = [['amount', 'num'], ['years', 'num'], ['kind', { afterTax: 'a', taxDeferred: 't' }]];
    // Version 1's annuity, and version 2's after it: what pays for it and its purchase date. taxDeferred, from before
    // Paid with said it, is written as whether Tax Deferred money pays and left out of the request.
    const V1_ANNUITY_FIELDS = [
        ['monthlyAmount', 'num'], ['investment', 'num'], ['type', { spia: 's', dia: 'd' }],
        ['startDate', 'date?'], ['taxDeferred', 'bool'], ['cola', 'bool'], ['colaRate', 'cola'],
    ];
    // Written: t and a. Read only: b and r (after-tax money now), o and 1-3 (left out)
    const PAID_WITH = { taxDeferred: 't', afterTax: 'a', brokerage: 'b', roth: 'r', owned: 'o', arrival1: '1', arrival2: '2', arrival3: '3' };
    const AFTER_TAX = ['afterTax', 'brokerage', 'roth'];
    const ANNUITY_FIELDS = [...V1_ANNUITY_FIELDS, ['paidWith', PAID_WITH], ['purchaseDate', 'date?']];
    // Version 3's job, after the annuities: the pay, then its dates only when there's pay
    const EMPLOYMENT_FIELDS = [['monthlyGross', 'num'], ['startDate', 'date'], ['endDate', 'date']];
    // Version 5's events, after the job and the phase ages: each kind's letter, and its values after the date and the
    // future-dollars flag. A name is percent-encoded, ~ included, so it can't break the list of values.
    const EVENT_KINDS = { mortgage: 'm', medicare: 'd', other: 'o', care: 'c' };
    const EVENT_FIELDS = {
        mortgage: [['monthlyChange', 'num']],
        medicare: [['premium', 'num'], ['costs', 'num']],
        other: [['monthlyChange', 'num'], ['name', 'name']],
        care: [['monthlyChange', 'num']],
    };
    const MAX_EVENTS = 7;
    const PHASE_AGE_FIELDS = [['slowGoAge', 'num'], ['laterLifeAge', 'num']];
    const DEFAULT_PHASE_AGES = { slowGoAge: 75, laterLifeAge: 85 };
    // Version 4's changes
    const OLD_CHANGE_FIELDS = [['amount', 'monthly'], ['year', 'num']];
    const MAX_OLD_CHANGES = 5;

    // Version 1's order: FIELDS with the one inheritance after the Social Security start date and the annuity flag last,
    // then, when it's flagged, the annuity's values (V1_ANNUITY_FIELDS)
    const V1_FIELDS = [
        ...FIELDS.slice(0, 14), ['newMoney', 'num'], ['yearNewMoney', 'num'], ...FIELDS.slice(14), ['includeAnnuity', 'bool'],
    ];

    const NUMBER = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i;
    const DATE = /^(\d{4})(\d{2})(\d{2})$/;
    // Rounded so float noise (0.035 × 100 = 3.5000000000000004) doesn't lengthen the link
    const tidy = (value) => String(Number(value.toFixed(6)));

    function write(value, how) {
        if (typeof how === 'object') return how[value];
        switch (how) {
            case 'num': return tidy(value);
            case 'monthly': return tidy(value / 12);
            case 'pct': return tidy(value * 100);
            case 'bool': return value ? '1' : '0';
            case 'cola': return '2';
            case 'date': return value.replaceAll('-', '');
            case 'date?': return value ? value.replaceAll('-', '') : '';
            // A name cut inside an emoji can't be encoded as it is
            case 'name': return encodeURIComponent(value.toWellFormed?.() ?? value).replaceAll('~', '%7E');
        }
    }

    // The value, or undefined when the text isn't one
    function read(text, how) {
        if (text === undefined) return undefined;
        if (typeof how === 'object') return Object.keys(how).find((key) => how[key] === text);
        if (how === 'bool') return text === '1' ? true : text === '0' ? false : undefined;
        if (how === 'date?' && text === '') return null;
        if (how === 'date' || how === 'date?') {
            const m = DATE.exec(text);
            if (!m) return undefined;
            const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
            return date.getUTCMonth() === +m[2] - 1 && date.getUTCDate() === +m[3] ? `${m[1]}-${m[2]}-${m[3]}` : undefined;
        }
        if (how === 'name') {
            try {
                const name = decodeURIComponent(text);
                return name.trim() !== '' && name.length <= 40 ? name : undefined;
            } catch {
                return undefined;
            }
        }
        if (how === 'cola') return NUMBER.test(text) ? null : undefined;
        if (!NUMBER.test(text)) return undefined;
        const n = Number(text);
        if (!Number.isFinite(n)) return undefined;
        return how === 'monthly' ? n * 12 : how === 'pct' ? n / 100 : n;
    }

    const toBase64Url = (text) => btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    const fromBase64Url = (text) => atob(text.replaceAll('-', '+').replaceAll('_', '/'));

    // The hash (without #) for a request as the page sends it to /api/run, and the phase ages on the page
    function encode(request, phaseAges = DEFAULT_PHASE_AGES) {
        const arrivals = (request.moneyArrivals ?? []).slice(0, MAX_ROWS);
        const annuities = (request.annuities ?? []).slice(0, MAX_ROWS);
        const events = (request.spendingEvents ?? []).slice(0, MAX_EVENTS);
        const values = [
            ...FIELDS.map(([name, how]) => write(request[name], how)),
            String(arrivals.length),
            ...arrivals.flatMap((arrival) => ARRIVAL_FIELDS.map(([name, how]) => write(name === 'kind' ? arrival.kind ?? 'afterTax' : arrival[name], how))),
            String(annuities.length),
            // A SPIA leaves out the start date it doesn't use
            ...annuities.flatMap((annuity) => ANNUITY_FIELDS.map(([name, how]) => write(annuityValue(annuity, name), how))),
            // No job (or no pay): just 0
            ...(request.employment?.monthlyGross > 0
                ? EMPLOYMENT_FIELDS.map(([name, how]) => write(request.employment[name], how))
                : ['0']),
            ...PHASE_AGE_FIELDS.map(([name, how]) => write(phaseAges[name], how)),
            String(events.length),
            ...events.flatMap((event) => [
                write(event.kind, EVENT_KINDS), write(event.date, 'date'), write(event.futureDollars, 'bool'),
                ...EVENT_FIELDS[event.kind].map(([name, how]) => write(event[name], how)),
            ]),
        ];
        return `s=${VERSION}.${toBase64Url(values.join('~'))}`;
    }

    function annuityValue(annuity, name) {
        const paidWith = AFTER_TAX.includes(annuity.paidWith) ? 'afterTax' : 'taxDeferred';
        switch (name) {
            case 'startDate': return annuity.type === 'dia' ? annuity.startDate : null;
            case 'taxDeferred': return paidWith === 'taxDeferred';
            case 'paidWith': return paidWith;
            default: return annuity[name];
        }
    }

    // A decoded annuity as the page sends it: Paid with Tax Deferred or after-tax money, or null (left out) when it was
    // already owned or paid with a money-arriving row
    function purchaseOf(annuity) {
        if (!['taxDeferred', ...AFTER_TAX].includes(annuity.paidWith)) return null;
        const { taxDeferred, ...rest } = annuity;
        return { ...rest, paidWith: AFTER_TAX.includes(annuity.paidWith) ? 'afterTax' : 'taxDeferred' };
    }

    // Reads fields from values starting at at into target, or returns false when one isn't a value (cola is checked, not kept)
    function readInto(target, fields, values, at) {
        for (let i = 0; i < fields.length; i++) {
            const value = read(values[at + i], fields[i][1]);
            if (value === undefined) return false;
            if (fields[i][1] !== 'cola') target[fields[i][0]] = value;
        }
        return true;
    }

    // A count of rows: 0 to 3 (or to another most), nothing else
    const count = (text, max = MAX_ROWS) => (/^\d$/.test(text ?? '') && Number(text) <= max ? Number(text) : undefined);

    // Version 5's events starting at at: { events, at (after them) }, or null
    function readEvents(values, at) {
        const n = count(values[at++], MAX_EVENTS);
        if (n === undefined) return null;
        const events = [];
        for (let i = 0; i < n; i++) {
            const event = {};
            if (!readInto(event, [['kind', EVENT_KINDS], ['date', 'date'], ['futureDollars', 'bool']], values, at)) return null;
            const fields = EVENT_FIELDS[event.kind];
            if (!readInto(event, fields, values, at + 3)) return null;
            at += 3 + fields.length;
            events.push(event);
        }
        if (events.filter((event) => event.kind === 'care').length > 1) return null;
        return { events, at };
    }

    // Versions 2 to 5: version 3 adds the job after the annuities, version 4 the old changes after the job, and version 5
    // the phase ages and events in their place
    function decodeV2(values, version) {
        const request = {};
        if (!readInto(request, FIELDS, values, 0)) return null;
        let at = FIELDS.length;
        const rows = (fields, max) => {
            const n = count(values[at++], max);
            if (n === undefined) return null;
            const list = [];
            for (let i = 0; i < n; i++, at += fields.length) {
                const row = {};
                if (!readInto(row, fields, values, at)) return null;
                list.push(row);
            }
            return list;
        };
        request.moneyArrivals = rows(ARRIVAL_FIELDS);
        if (!request.moneyArrivals) return null;
        request.annuities = rows(ANNUITY_FIELDS);
        if (!request.annuities) return null;
        if (request.annuities.some((annuity) => annuity.type === 'dia' && !annuity.startDate)) return null;
        request.annuities = request.annuities.map(purchaseOf).filter(Boolean);
        request.employment = null;
        request.spendingEvents = [];
        request.phaseAges = { ...DEFAULT_PHASE_AGES };
        if (version !== '2') {
            const pay = read(values[at], 'num');
            if (pay === undefined || pay < 0) return null;
            if (pay > 0) {
                const job = {};
                if (!readInto(job, EMPLOYMENT_FIELDS, values, at)) return null;
                request.employment = job;
                at += EMPLOYMENT_FIELDS.length;
            } else {
                at += 1;
            }
        }
        if (version === '4') {
            if (!rows(OLD_CHANGE_FIELDS, MAX_OLD_CHANGES)) return null;
        }
        if (version === '5' || version === VERSION) {
            if (!readInto(request.phaseAges, PHASE_AGE_FIELDS, values, at)) return null;
            const read = readEvents(values, at + PHASE_AGE_FIELDS.length);
            if (!read) return null;
            request.spendingEvents = read.events;
            at = read.at;
        }
        return at === values.length ? request : null;
    }

    // Version 1: its one inheritance as one row; its annuity, if included, was one already owned, so it's checked and left out
    function decodeV1(values) {
        const withAnnuity = values.length === V1_FIELDS.length + V1_ANNUITY_FIELDS.length;
        if (values.length !== V1_FIELDS.length && !withAnnuity) return null;
        const flat = {};
        if (!readInto(flat, V1_FIELDS, values, 0)) return null;
        if (flat.includeAnnuity !== withAnnuity) return null;
        const annuity = {};
        if (withAnnuity && !readInto(annuity, V1_ANNUITY_FIELDS, values, V1_FIELDS.length)) return null;
        if (withAnnuity && annuity.type === 'dia' && !annuity.startDate) return null;
        const { newMoney, yearNewMoney, includeAnnuity, ...request } = flat;
        request.moneyArrivals = newMoney !== 0 ? [{ amount: newMoney, years: yearNewMoney, kind: 'afterTax' }] : [];
        request.annuities = [];
        request.employment = null;
        request.spendingEvents = [];
        request.phaseAges = { ...DEFAULT_PHASE_AGES };
        return request;
    }

    // The request a hash holds (with or without its #), or null when it isn't a link of a version this page reads. A link
    // is taken whole or not at all.
    function decode(hash) {
        const m = /^#?s=(\d+)\.([A-Za-z0-9_-]+)$/.exec(hash || '');
        if (!m || !['1', '2', '3', '4', '5', VERSION].includes(m[1])) return null;
        let values;
        try {
            values = fromBase64Url(m[2]).split('~');
        } catch {
            return null;
        }
        return m[1] === '1' ? decodeV1(values) : decodeV2(values, m[1]);
    }

    // The paid features a request's inputs use: those the server refuses for Free (FreeTier.LockedInputs/LockedAnnuity),
    // and a Roth or Brokerage split other than the Free shares (FreeTier.SplitAccounts would re-split it, so the run
    // wouldn't be the one shared). defaults: the page's own - { standardDeduction: { single, married }, assetMix (the
    // returns, std. devs and correlation as the API takes them), shares (/api/me's freeDefaults, or null) }.
    function featuresNeeded(request, defaults) {
        const needed = [];
        const arrivals = request.moneyArrivals ?? [];
        const annuities = request.annuities ?? [];
        if (request.enableRothConversions) needed.push('roth-conversions');
        if (arrivals.some((arrival) => arrival.amount !== 0)) needed.push('inheritance');
        const deduction = defaults.standardDeduction[request.filingStatus === 'married' ? 'married' : 'single'];
        if (Math.abs(request.annualStandardDeduction - deduction) > 0.005) needed.push('standard-deduction');
        if (Object.keys(defaults.assetMix).some((name) => Math.abs(request[name] - defaults.assetMix[name]) > 1e-9)) needed.push('custom-returns');
        if (annuities.length > 0) needed.push('annuity');
        if (annuities.some((annuity) => annuity.cola)) needed.push('annuity-cola');
        if ((request.spendingEvents ?? []).length > 0) needed.push('graduated-withdrawals');
        const shares = defaults.shares;
        if (shares) {
            const roth = request.initialRothBasis + request.initialRothUnrealizedGain;
            const brokerage = request.initialBrokerageBasis + request.initialBrokerageUnrealizedGain;
            if (Math.abs(request.initialRothBasis - roth * shares.rothBasisShare) > 1
                || Math.abs(request.initialBrokerageUnrealizedGain - brokerage * shares.brokerageGainShare) > 1) needed.push('account-basis-split');
        }
        return needed;
    }

    return { encode, decode, featuresNeeded };
})();
