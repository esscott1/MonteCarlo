// Checks the acceptance-testing personas (tests/uat/personas; run by ci.yml: node --test): every persona opens with the
// app's own reader of saved inputs files (wwwroot/inputs-file.js), every file made to be refused is refused for its one
// reason, and the folder and its README list the same files. The game-uat agent uploads these on play.html, so a persona
// that stopped opening would look to it like a bug in the game. A new saved inputs file version keeps the old ones
// opening, so this passes until someone breaks a file; the README says to add a new input to the personas then.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const folder = join(root, 'tests', 'uat', 'personas');
const context = { window: {} };
vm.runInNewContext(readFileSync(join(root, 'MonteCarloSimulation.Web', 'wwwroot', 'inputs-file.js'), 'utf8'), context);
const { InputsFile } = context.window;

const files = readdirSync(folder).filter((name) => name.endsWith('.json')).sort();
const parse = (name) => InputsFile.parse(readFileSync(join(folder, name), 'utf8'));

// The personas by number, and the page each was saved from
const PERSONAS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
const pageOf = (number) => (number === '11' ? 'optimizer' : 'runner');
// The files that must be refused, and the one reason for each
const REFUSED = { x1: 'notInputs', x2: 'damaged', x3: 'newer' };

const prefix = (name) => name.slice(0, name.indexOf('-'));

test('the folder holds personas 01 to 11 and refused files x1 to x3, one of each', () => {
    const expected = [...PERSONAS, ...Object.keys(REFUSED)];
    const found = files.map(prefix);
    assert.deepEqual(expected.filter((each) => !found.includes(each)), [], 'missing from tests/uat/personas');
    assert.deepEqual(files.filter((name) => !expected.includes(prefix(name))), [], 'not a persona (01 to 11) or a refused file (x1 to x3)');
    assert.deepEqual(files.filter((name, at) => prefix(name) === prefix(files[at - 1] ?? '')), [], 'a second file with the same number');
});

for (const name of files.filter((each) => PERSONAS.includes(prefix(each)))) {
    test(`${name} opens as a saved inputs file`, () => {
        const result = parse(name);
        assert.equal(result.error, undefined, `${name} is refused as "${result.error}"`);
        assert.equal(result.file.page, pageOf(prefix(name)), `${name} was saved from the wrong page`);
    });
}

for (const name of files.filter((each) => prefix(each) in REFUSED)) {
    const reason = REFUSED[prefix(name)];
    test(`${name} is refused as "${reason}"`, () => {
        const result = parse(name);
        assert.equal(result.file, undefined, `${name} opens, and must be refused as "${reason}"`);
        assert.equal(result.error, reason, `${name} is refused for the wrong reason`);
    });
}

test('the README lists every file in the folder, and only those', () => {
    const readme = readFileSync(join(folder, 'README.md'), 'utf8');
    // A table row's first cell: | `01-page-defaults` | ...
    const listed = [...readme.matchAll(/^\|\s*`([^`|]+)`\s*\|/gm)].map((row) => row[1]).sort();
    const present = files.map((name) => name.replace(/\.json$/, ''));
    assert.deepEqual(present.filter((name) => !listed.includes(name)), [], 'in the folder but not in README.md');
    assert.deepEqual(listed.filter((name) => !present.includes(name)), [], 'in README.md but not in the folder');
});
