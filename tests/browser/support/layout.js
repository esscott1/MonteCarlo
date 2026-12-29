// Layout baselines (research R8, data-model.md "Layout baseline"): the position and size of each element, measured from
// the top-left corner of its section, saved in baselines/layout/<name>.json and compared within one tolerance, so
// "nothing else moved" is a test. `npm run test:update` rewrites the baselines after an intended layout change; review
// their diff like code. CI never writes one, so a missing baseline fails there.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

// One tolerance for the whole suite, in CSS px, set by measuring Windows against CI (tasks T033): on 2026-12-28 Windows
// repeated every measurement exactly and Linux CI differed by at most 1 px (51 of the elements by 0.5 or 1), so the
// largest difference plus 1.
export const TOLERANCE_PX = 2;

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'baselines', 'layout');
const round = (n) => Math.round(n * 2) / 2;

// Each target's box from the section's top-left corner, rounded to 0.5 px. `targets` maps a name to a selector, or to
// { selector, closest } to measure the nearest ancestor matching `closest` (a field's label). A target that isn't
// shown is left out, so one appearing or disappearing is a difference too.
export async function measure(page, section, targets) {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState('networkidle');
    const boxes = await page.evaluate(({ section, targets }) => {
        const base = document.querySelector(section);
        if (!base) throw new Error(`No section ${section}`);
        const origin = base.getBoundingClientRect();
        const out = { section: { x: 0, y: 0, width: origin.width, height: origin.height } };
        for (const [name, target] of Object.entries(targets)) {
            const { selector, closest } = typeof target === 'string' ? { selector: target } : target;
            let el = document.querySelector(selector);
            if (el && closest) el = el.closest(closest);
            if (!el) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            out[name] = { x: r.left - origin.left, y: r.top - origin.top, width: r.width, height: r.height };
        }
        return out;
    }, { section, targets });
    return Object.fromEntries(Object.entries(boxes).map(([name, b]) =>
        [name, { x: round(b.x), y: round(b.y), width: round(b.width), height: round(b.height) }]));
}

function differences(expected, actual) {
    const found = [];
    for (const name of Object.keys(expected)) {
        if (!actual[name]) { found.push(`${name}: missing (expected ${JSON.stringify(expected[name])})`); continue; }
        for (const key of ['x', 'y', 'width', 'height']) {
            const delta = actual[name][key] - expected[name][key];
            if (Math.abs(delta) > TOLERANCE_PX) found.push(`${name}.${key}: ${expected[name][key]} -> ${actual[name][key]} (${delta > 0 ? '+' : ''}${delta})`);
        }
    }
    for (const name of Object.keys(actual)) if (!expected[name]) found.push(`${name}: new (${JSON.stringify(actual[name])})`);
    return found;
}

// Measures the targets and compares them with the baseline <name>.json, or writes it: always under --update-snapshots
// (all or changed), and when it's missing under the local default (missing). meta: { page, size, variant }.
export async function expectLayout(page, testInfo, name, meta, section, targets) {
    const elements = await measure(page, section, targets);
    const file = path.join(dir, `${name}.json`);
    const mode = testInfo.config.updateSnapshots;
    if (mode === 'all' || mode === 'changed' || (mode === 'missing' && !fs.existsSync(file))) {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, `${JSON.stringify({ ...meta, section, elements }, null, 2).replace(/\n/g, '\r\n')}\r\n`);
        return;
    }
    expect(fs.existsSync(file), `layout baseline ${name}.json exists (run npm run test:update locally)`).toBe(true);
    const baseline = JSON.parse(fs.readFileSync(file, 'utf8'));
    const found = differences(baseline.elements, elements);
    if (found.length) {
        throw new Error(`Layout moved more than ${TOLERANCE_PX} px: ${meta.page}, ${meta.size}${meta.variant ? `, ${meta.variant}` : ''} (${section})\n  ${found.join('\n  ')}`);
    }
}
