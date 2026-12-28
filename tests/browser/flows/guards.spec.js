// The suite's own rules, checked like any other test.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '../support/fixtures.js';
import { coverage, formNames } from '../support/fields.js';
import { openOptimizer, openRunner } from '../support/pages.js';
import runnerFields from '../fields/runner.js';
import optimizerFields from '../fields/optimizer.js';

const here = fileURLToPath(import.meta.url);
const root = path.join(path.dirname(here), '..');

function files(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? files(full) : entry.name.endsWith('.js') ? [full] : [];
    });
}

// Tests wait for what the page shows, never for a time (FR-005). This file names the forbidden calls, so it's skipped.
test('no test waits for a fixed time', () => {
    const forbidden = /\b(waitForTimeout|setTimeout)\s*\(/;
    const found = [];
    for (const file of ['flows', 'support', 'fields'].flatMap((dir) => files(path.join(root, dir)))) {
        if (file === here) continue;
        fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
            if (forbidden.test(line)) found.push(`${path.relative(root, file)}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(found, 'hand-written waits').toEqual([]);
});

// Every input a visitor can use has a field inventory entry, and every entry names an input on the page (FR-013): a field
// added later fails here until it's covered. Checked as Plus with every row type at its most, so every input shows.
const pages = [
    { label: 'Scenario runner', open: openRunner, form: '#run-form', inventory: runnerFields, inventoryFile: 'fields/runner.js' },
    { label: 'Optimizer', open: openOptimizer, form: '#optimal-form', inventory: optimizerFields, inventoryFile: 'fields/optimizer.js' },
];

for (const p of pages) {
    test(`every input on the ${p.label} is in ${p.inventoryFile}`, async ({ plusPage }) => {
        const { missing, stale } = coverage(p.inventory, await formNames(plusPage, p, p.inventory));
        expect(missing, `inputs on the ${p.label} with no entry in ${p.inventoryFile}`).toEqual([]);
        expect(stale, `entries in ${p.inventoryFile} with no input on the ${p.label}`).toEqual([]);
    });
}
