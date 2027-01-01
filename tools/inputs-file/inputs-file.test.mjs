// Checks the saved inputs file (wwwroot/inputs-file.js; run by ci.yml: node --test): what it writes, what it accepts and
// what it refuses. The example files are each version as saved on each page; they must open in every later version.
// Version 1 had spending changes on each page, which version 2's events replaced: they're left out, and the file says so.
// Version 3 (#189) is version 2 with later-life care among the events.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const context = { window: {} };
vm.runInNewContext(readFileSync(join(here, '..', '..', 'MonteCarloSimulation.Web', 'wwwroot', 'inputs-file.js'), 'utf8'), context);
const { InputsFile } = context.window;
// Values made inside the VM have its own prototypes, which deepEqual tells apart
const plain = (value) => JSON.parse(JSON.stringify(value));
const parse = (content) => plain(InputsFile.parse(content));

const example = (page, version = 3) => readFileSync(join(here, `version-${version}-${page}.json`), 'utf8');
const EXAMPLES = { runner: example('runner'), optimizer: example('optimizer') };
const PAGES = Object.keys(EXAMPLES);
const data = (page) => JSON.parse(EXAMPLES[page]);

// An example with one change, as text
function changed(page, change) {
    const file = data(page);
    change(file, file.inputs);
    return JSON.stringify(file);
}

for (const page of PAGES) {
    test(`${page}: the version 3 example opens unchanged`, () => {
        const { page: from, saved, inputs } = data(page);
        assert.deepEqual(parse(EXAMPLES[page]), { file: { page: from, saved, inputs } });
        assert.equal(inputs.shared.events.at(-1).kind, 'care');
    });

    test(`${page}: a version 2 file still opens as it was saved`, () => {
        const { page: from, saved, inputs } = JSON.parse(example(page, 2));
        assert.deepEqual(parse(example(page, 2)), { file: { page: from, saved, inputs } });
    });

    test(`${page}: building from the example's inputs gives the example`, () => {
        const file = data(page);
        assert.equal(InputsFile.build(page, file.saved, file.inputs), EXAMPLES[page].replace(/\r\n/g, '\n'));
    });

    test(`${page}: a version 1 file opens with the page's own phase ages and no events, its changes left out`, () => {
        const old = JSON.parse(example(page, 1));
        const expected = (file) => {
            const { lifePhases, ...own } = file.inputs[page];
            return { page, saved: file.saved, inputs: { shared: { ...file.inputs.shared, lifePhases: { slowGoAge: '75', laterLifeAge: '85' }, events: [] }, [page]: own } };
        };
        assert.deepEqual(parse(example(page, 1)), { file: { ...expected(old), oldChanges: true } });
        // Without any, there's nothing to say
        old.inputs[page].lifePhases = [];
        assert.deepEqual(parse(JSON.stringify(old)), { file: expected(old) });
        // Still taken whole or not at all
        delete old.inputs[page].lifePhases;
        assert.deepEqual(parse(JSON.stringify(old)), { error: 'damaged' });
    });
}

test('the file name says what it is, the page and the day', () => {
    assert.equal(InputsFile.fileName('runner', '2027-01-15'), 'financial-freedom-runner-inputs-2027-01-15.json');
    assert.equal(InputsFile.fileName('optimizer', '2027-01-15'), 'financial-freedom-optimizer-inputs-2027-01-15.json');
});

test('optional fields may be absent, and are kept when present', () => {
    const { shared } = parse(changed('runner', (f, i) => { i.shared.roth.total = '37500'; })).file.inputs;
    assert.equal(shared.roth.total, '37500');
    assert.equal('total' in shared.brokerage, false);
    const spia = parse(changed('runner', (f, i) => {
        Object.assign(i.runner.annuities[0], { type: 'spia', ownQuote: false, rateSex: 'female' });
        delete i.runner.annuities[0].startDate;
        delete i.runner.annuities[0].monthlyPayment;
    })).file.inputs.runner.annuities[0];
    assert.equal(spia.rateSex, 'female');
    assert.equal('startDate' in spia || 'monthlyPayment' in spia, false);
});

test('names the version does not know are ignored', () => {
    const text = changed('runner', (f, i) => {
        f.extra = 1;
        i.shared.extra = { a: 1 };
        i.shared.events[0].extra = true;
        i.runner.lifePhases = 7;
        i.optimizer = { nonsense: true };
    });
    assert.deepEqual(parse(text), parse(EXAMPLES.runner));
});

test('empty and out-of-range values load as they are: the page says what is wrong with them', () => {
    const { shared } = parse(changed('runner', (f, i) => {
        i.shared.birthdate = '';
        i.shared.planThroughAge = '999';
        i.shared.taxDeferred = 'abc';
        i.shared.assets.stockAllocation = '-5';
    })).file.inputs;
    assert.deepEqual([shared.birthdate, shared.planThroughAge, shared.taxDeferred, shared.assets.stockAllocation], ['', '999', 'abc', '-5']);
});

test('a byte-order mark and blank lines around the file do not matter', () => {
    assert.deepEqual(parse(`\uFEFF\r\n${EXAMPLES.runner}\r\n`), parse(EXAMPLES.runner));
});

test('the writer cuts text at 100 characters, so what it saves always loads', () => {
    const { inputs, saved } = data('runner');
    inputs.shared.taxDeferred = '9'.repeat(150);
    const { file } = parse(InputsFile.build('runner', saved, inputs));
    assert.equal(file.inputs.shared.taxDeferred, '9'.repeat(100));
});

test('some other file is not a saved inputs file', () => {
    for (const content of ['', '   ', 'hello', '\uFFFDPNG\r\n\u001A', '[]', '"text"', '42', 'null', '{}', '{"format":"something-else","version":1}']) {
        assert.deepEqual(parse(content), { error: 'notInputs' }, JSON.stringify(content));
    }
});

test('a file cut short is damaged', () => {
    for (const part of [0.1, 0.5, 0.9]) {
        assert.deepEqual(parse(EXAMPLES.runner.slice(0, Math.floor(EXAMPLES.runner.length * part))), { error: 'damaged' }, String(part));
    }
});

test('a later version is newer; any other wrong version is damaged', () => {
    for (const version of [4, 99]) assert.deepEqual(parse(changed('runner', (f) => { f.version = version; })), { error: 'newer' });
    for (const version of [0, -1, 1.5, 2.5, '1', '2', '3', null]) {
        assert.deepEqual(parse(changed('runner', (f) => { f.version = version; })), { error: 'damaged' }, JSON.stringify(version));
    }
    assert.deepEqual(parse(changed('runner', (f) => { delete f.version; })), { error: 'damaged' });
});

const damaged = (page, change, what) => assert.deepEqual(parse(changed(page, change)), { error: 'damaged' }, what);

test('an unknown page, or the wrong page\'s part, is damaged', () => {
    damaged('runner', (f) => { f.page = 'other'; });
    damaged('runner', (f) => { f.page = 'toString'; });
    damaged('runner', (f) => { delete f.page; });
    damaged('runner', (f) => { f.page = 'optimizer'; });
});

// Every place in a file: [path, value]
function places(value, path = []) {
    if (value === null || typeof value !== 'object') return [[path, value]];
    return [[path, value], ...Object.entries(value).flatMap(([name, v]) => places(v, [...path, name]))];
}
const at = (file, path) => path.reduce((o, name) => o[name], file);

for (const page of PAGES) {
    test(`${page}: every field but the optional ones is required, and has its own type`, () => {
        // The example's DIA with the visitor's own quote needs both of its optional fields, so none there may go;
        // Medicare's costs may, when they follow the estimate
        for (const [path, value] of places(data(page)).filter(([p]) => p.length > 0 && p[0] !== 'format')) {
            const name = path.at(-1);
            const parent = path.slice(0, -1);
            // A row taken out is just fewer rows, tested below
            if (!/^\d+$/.test(name) && name !== 'costs') damaged(page, (f) => { delete at(f, parent)[name]; }, `${path.join('.')} missing`);
            for (const wrong of [null, 7, [7], typeof value === 'boolean' ? 'true' : true]) {
                if (name === 'version') continue;
                damaged(page, (f) => { at(f, parent)[name] = wrong; }, `${path.join('.')} = ${JSON.stringify(wrong)}`);
            }
        }
    });
}

test('an unknown choice is damaged', () => {
    damaged('runner', (f, i) => { i.shared.filingStatus = 'head'; });
    damaged('runner', (f, i) => { i.shared.moneyArriving[0].kind = 'roth'; });
    damaged('runner', (f, i) => { i.runner.annuities[0].type = 'fixed'; });
    for (const kind of ['college', 'toString']) damaged('runner', (f, i) => { i.shared.events[0].kind = kind; });
    damaged('runner', (f, i) => { i.runner.annuities[0].paidWith = 'roth'; });
    damaged('runner', (f, i) => { i.runner.annuities[0].rateSex = 'other'; });
    damaged('optimizer', (f, i) => { i.optimizer.simulatedMarkets = '1000'; });
    damaged('optimizer', (f, i) => { i.optimizer.annuityGender = 'other'; });
});

test('text over 100 characters is damaged', () => {
    damaged('runner', (f, i) => { i.shared.taxDeferred = '9'.repeat(101); });
    damaged('runner', (f, i) => { i.shared.roth.total = '9'.repeat(101); });
    damaged('runner', (f) => { f.saved = '9'.repeat(101); });
});

test('too many or too few rows are damaged; the most rows load', () => {
    const times = (list, n) => Array.from({ length: n }, () => list[0]);
    const limits = [
        ['runner', 'shared', 'moneyArriving', 1, 3], ['runner', 'runner', 'annuities', 0, 3],
        ['runner', 'shared', 'events', 0, 7], ['optimizer', 'shared', 'events', 0, 7],
    ];
    for (const [page, part, list, min, max] of limits) {
        for (const count of [min, max]) {
            const { file } = parse(changed(page, (f, i) => { i[part][list] = times(i[part][list], count); }));
            assert.equal(file.inputs[part][list].length, count, `${list}: ${count}`);
        }
        if (min > 0) damaged(page, (f, i) => { i[part][list] = []; }, `${list}: none`);
        damaged(page, (f, i) => { i[part][list] = times(i[part][list], max + 1); }, `${list}: ${max + 1}`);
    }
});

test('Medicare can be in a file once', () => {
    damaged('runner', (f, i) => { i.shared.events.push(i.shared.events[1]); });
});

test('later-life care can be in a file once, and says whether it still follows the age', () => {
    const care = (i) => i.shared.events.at(-1);
    damaged('runner', (f, i) => { i.shared.events.push(care(i)); }, 'two');
    damaged('runner', (f, i) => { delete care(i).followsAge; }, 'no followsAge');
    damaged('runner', (f, i) => { care(i).followsAge = 'yes'; }, 'followsAge not a flag');
    const own = parse(changed('runner', (f, i) => { care(i).followsAge = false; care(i).date = '2055-01-01'; }));
    assert.deepEqual(own.file.inputs.shared.events.at(-1), { kind: 'care', date: '2055-01-01', monthlyChange: '1000', futureDollars: true, followsAge: false });
});
