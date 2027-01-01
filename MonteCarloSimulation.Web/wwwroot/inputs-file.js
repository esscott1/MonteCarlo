// The saved inputs file (#174): one JSON format for the Scenario Runner and the Spending Optimizer, described in
// specs/029-save-load-inputs/contracts/inputs-file.md (version 3: specs/035-later-life-care-event/contracts/inputs-file-v3.md). This script only writes and checks it: no page and no text here, so
// tools/inputs-file/inputs-file.test.mjs covers it. saved-inputs.js has the buttons, and each page reads and fills its form.
//
// A version's shape never changes. A new or changed input means a new version beside this one, with older versions brought
// up to it as they're read, so a file saved today always opens.
window.InputsFile = (() => {
    const FORMAT = 'financial-freedom-planner-inputs';
    const VERSION = 3;
    // Characters in one text field. The writer cuts a longer entry, so a file it saves always loads.
    const MAX_TEXT = 100;
    const PAGES = ['runner', 'optimizer'];

    // --- The shape: each part copies the value it's given, keeping only the names it knows. Writing cuts long text;
    // reading refuses it, like everything else that doesn't fit (Unfit). ---

    class Unfit extends Error { }

    const text = (value, writing) => {
        if (typeof value !== 'string') throw new Unfit();
        if (value.length > MAX_TEXT && !writing) throw new Unfit();
        return value.slice(0, MAX_TEXT);
    };
    const flag = (value) => {
        if (typeof value !== 'boolean') throw new Unfit();
        return value;
    };
    const choice = (...options) => (value) => {
        if (!options.includes(value)) throw new Unfit();
        return value;
    };
    const optional = (part) => Object.assign((value, writing) => part(value, writing), { optional: true });
    const group = (parts, rule = () => true) => (value, writing) => {
        if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Unfit();
        const copy = {};
        for (const [name, part] of Object.entries(parts)) {
            if (part.optional && value[name] === undefined) continue;
            copy[name] = part(value[name], writing);
        }
        if (!rule(copy)) throw new Unfit();
        return copy;
    };
    const rows = (min, max, part) => (value, writing) => {
        if (!Array.isArray(value) || value.length < min || value.length > max) throw new Unfit();
        return value.map((row) => part(row, writing));
    };

    const sex = choice('male', 'female');
    // `total`: what a Free visitor entered, who has no split of their own
    const account = group({ basis: text, gain: text, total: optional(text) });

    const SHARED_V1 = {
        balancesAsOf: text,
        birthdate: text,
        filingStatus: choice('single', 'married'),
        planThroughAge: text,
        assets: group({
            stockAllocation: text, stockReturn: text, stockStdDev: text,
            bondAllocation: text, bondReturn: text, bondStdDev: text,
            cashAllocation: text, cashReturn: text, cashStdDev: text,
            stockBondCorrelation: text,
        }),
        taxDeferred: text,
        roth: account,
        brokerage: account,
        allowRothConversions: flag,
        moneyArriving: rows(1, 3, group({ amount: text, years: text, kind: choice('afterTax', 'taxDeferred') })),
        job: group({ monthlyPay: text, startDate: text, lastDay: text }),
        standardDeduction: text,
    };

    // The Life Phases tab (version 2): the two phase ages, and the events. Medicare's date follows the birthdate, so it isn't
    // saved, and its costs are only when they're the visitor's own rather than the estimate. Version 3 adds later-life care
    // (#189), once at most, with whether its date still follows the tab's Later-life care age; a version 2 file is a version
    // 3 file without one, so both are read alike.
    const EVENTS = {
        mortgage: group({ kind: text, date: text, monthlyChange: text, futureDollars: flag }),
        medicare: group({ kind: text, premium: text, costs: optional(text), futureDollars: flag }),
        care: group({ kind: text, date: text, monthlyChange: text, futureDollars: flag, followsAge: flag }),
        other: group({ kind: text, name: text, date: text, monthlyChange: text, futureDollars: flag }),
    };
    const event = (value, writing) => EVENTS[choice(...Object.keys(EVENTS))(value?.kind)](value, writing);
    const events = (value, writing) => {
        const list = rows(0, 7, event)(value, writing);
        if (['medicare', 'care'].some((kind) => list.filter((row) => row.kind === kind).length > 1)) throw new Unfit();
        return list;
    };
    const SHARED = group({ ...SHARED_V1, lifePhases: group({ slowGoAge: text, laterLifeAge: text }), events });

    const OWN = {
        runner: {
            monthlySpending: text,
            iterations: text,
            socialSecurity: group({ startDate: text, monthlyAmount: text }),
            // A DIA has a start date, and the visitor's own quote its payment; any other payment is worked out from the
            // rates of the day the file is loaded
            annuities: rows(0, 3, group({
                type: choice('spia', 'dia'), price: text, paidWith: choice('taxDeferred', 'afterTax'), purchaseDate: text,
                startDate: optional(text), cola: flag, ownQuote: flag, monthlyPayment: optional(text), rateSex: optional(sex),
            }, (a) => (a.type !== 'dia' || a.startDate !== undefined) && (!a.ownQuote || a.monthlyPayment !== undefined))),
        },
        optimizer: {
            simulatedMarkets: choice('500', '333', '167'),
            minimumConfidence: text,
            maximumConfidence: text,
            chooseMix: flag,
            socialSecurity: group({ at62: text, at67: text, at70: text }),
            considerAnnuities: flag,
            annuityGender: sex,
        },
    };
    // Version 1's spending changes, which each page had its own kind of. They aren't converted: a file with some says so.
    const V1_CHANGES = {
        runner: rows(0, 5, group({ monthlyAmount: text, year: text, date: text })),
        optimizer: rows(0, 5, group({ monthlyChange: text, year: text, date: text })),
    };

    const inputsOf = (page) => group({ shared: SHARED, [page]: group(OWN[page]) });

    // A version 1 file's inputs as version 2 has them: the page's own phase ages and no events
    function readV1(page, value) {
        const inputs = group({ shared: group(SHARED_V1), [page]: group({ ...OWN[page], lifePhases: V1_CHANGES[page] }) })(value);
        const { lifePhases: changes, ...own } = inputs[page];
        const shared = { ...inputs.shared, lifePhases: { slowGoAge: '75', laterLifeAge: '85' }, events: [] };
        return { inputs: { shared, [page]: own }, ...(changes.length > 0 ? { oldChanges: true } : {}) };
    }

    // The file's text. `day` is yyyy-mm-dd; `inputs` is { shared, runner } or { shared, optimizer }.
    function build(page, day, inputs) {
        const file = { format: FORMAT, version: VERSION, page, saved: day, inputs: inputsOf(page)(inputs, true) };
        return `${JSON.stringify(file, null, 2)}\n`;
    }

    const fileName = (page, day) => `financial-freedom-${page}-inputs-${day}.json`;

    // { file: { page, saved, inputs } }, with oldChanges: true when a version 1 file had spending changes (left out), or
    // { error }: 'notInputs' (some other file), 'damaged', or 'newer' (saved by a
    // version of the site this page doesn't know)
    function parse(content) {
        const json = String(content).replace(/^\uFEFF/, '').trim();
        if (!json.startsWith('{')) return { error: 'notInputs' };
        let data;
        try {
            data = JSON.parse(json);
        } catch {
            return { error: 'damaged' };
        }
        if (data.format !== FORMAT) return { error: 'notInputs' };
        if (Number.isInteger(data.version) && data.version > VERSION) return { error: 'newer' };
        if (![1, 2, VERSION].includes(data.version) || !PAGES.includes(data.page)) return { error: 'damaged' };
        try {
            const read = data.version === 1 ? readV1(data.page, data.inputs) : { inputs: inputsOf(data.page)(data.inputs) };
            return { file: { page: data.page, saved: text(data.saved), ...read } };
        } catch (err) {
            if (err instanceof Unfit) return { error: 'damaged' };
            throw err;
        }
    }

    return { FORMAT, VERSION, MAX_TEXT, build, fileName, parse };
})();
