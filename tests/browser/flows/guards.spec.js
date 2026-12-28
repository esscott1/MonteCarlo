// The suite's own rules, checked like any other test.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '../support/fixtures.js';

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
    for (const file of [...files(path.join(root, 'flows')), ...files(path.join(root, 'support'))]) {
        if (file === here) continue;
        fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
            if (forbidden.test(line)) found.push(`${path.relative(root, file)}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(found, 'hand-written waits').toEqual([]);
});
