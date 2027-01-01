// Field tests driven by a page's field inventory (fields/runner.js, fields/optimizer.js), and the coverage guard's view of
// a form. An inventory entry (data-model.md, "Field inventory"):
//   name       the input's name, or a pattern with {i} for row inputs (row 0 is the one tested, or row `at`)
//   tab        the tab panel's id, or null for inputs above the tabs
//   kind       money, number, percent, date, radio, checkbox, select or text
//   valid      { value, shows?, with? }: a value to enter and what the field shows afterwards (shows defaults to value);
//              a checkbox's value is true or false, a radio's or select's the option's value
//   invalid    { value, key | validity, with? }: a value breaking the field's rule, and the en.json key of its message
//              or the browser's own validity flag (rangeOverflow, valueMissing, ...)
//   with       [[name, value], ...] entered first, for both samples (an entry's own with is entered after it)
//   dependent  { name: value }: what another field shows after the valid sample
//   messages   { name: key }: another field's validation message after the valid sample
//   sums       [a, b]: two fields whose values add up to this one's after the valid sample
//   enables    [name, ...]: fields enabled by the valid sample
//   rows       { add, row, remove, max, initial, tab, atMax?, label }: the row type the input belongs to (its Add button
//              is on tab, and at the most rows is hidden, or disabled when atMax says so)
//   requires   the data-requires feature; a visitor without it finds the input locked
//   tier       'free' for inputs only a Free visitor uses (a Plus visitor's are hidden); otherwise tested as Plus
//   readOnly   / disabled: the input only shows a value, for every tier
import { expect } from '@playwright/test';
import { pattern } from './i18n.js';

// Row types both pages share
export const ROWS = {
    arrival: { add: '.arrival-add', row: '.arrival-rows .arrival-row', remove: '.arrival-remove', max: 3, initial: 1, tab: 'panel-income', atMax: 'disabled', label: 'money arriving' },
    // One Add button for four kinds: each new row's kind is chosen first, by its place (later-life care is added once)
    event: {
        add: '#event-add', row: '#event-rows .event-row', remove: '.event-remove', max: 7, initial: 0, tab: 'panel-phases', label: 'events',
        kind: { select: '#event-kind', order: ['mortgage', 'medicare', 'other', 'care', 'other', 'mortgage', 'other'] },
    },
};

const rowName = (name, i = 0) => name.replace('{i}', String(i));
const matches = (pattern, name) =>
    pattern === name || (pattern.includes('{i}') && new RegExp(`^${pattern.replace('{i}', '\\d+')}$`).test(name));

export const entryFor = (inventory, name) => inventory.find((e) => matches(e.name, name));

const control = (form, name) => form.locator(`[name="${name}"]`);

async function features(page) {
    return page.evaluate(async () => (await (await fetch('/api/me')).json()).features);
}

async function openTabOf(page, panel) {
    if (!panel) return;
    const tab = page.locator(`[role="tab"][aria-controls="${panel}"]`);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
}

async function addRows(page, rows, count) {
    await openTabOf(page, rows.tab);
    const all = page.locator(rows.row);
    for (let n = await all.count(); n < count; n++) {
        if (rows.kind) await page.locator(rows.kind.select).selectOption(rows.kind.order[n]);
        await page.locator(rows.add).click();
        await expect(all).toHaveCount(n + 1);
    }
}

// Enters a value the way the field takes it, then leaves the field (money fields format on leaving)
async function enter(form, inventory, name, value) {
    const entry = entryFor(inventory, name);
    if (!entry) throw new Error(`No inventory entry for "${name}"`);
    if (entry.kind === 'radio') return form.locator(`[name="${name}"][value="${value}"]`).check();
    const input = control(form, name);
    if (entry.kind === 'checkbox') return input.setChecked(value);
    if (entry.kind === 'select') return input.selectOption(value);
    await input.fill(value);
    await input.blur();
}

async function enterAll(form, inventory, pairs = []) {
    for (const [name, value] of pairs) await enter(form, inventory, rowName(name), value);
}

const isValid = (input) => input.evaluate((el) => el.validity.valid);

// Opens the page, adds the entry's row and opens its tab. Returns the form and the concrete input name.
async function prepare(page, cfg, entry) {
    await cfg.open(page);
    const form = page.locator(cfg.form);
    if (entry.rows) await addRows(page, entry.rows, (entry.at ?? 0) + 1);
    await openTabOf(page, entry.tab);
    return { form, name: rowName(entry.name, entry.at) };
}

async function checkValid(page, cfg, inventory, entry) {
    const { form, name } = await prepare(page, cfg, entry);
    const input = entry.kind === 'radio' ? form.locator(`[name="${name}"]`).first() : control(form, name);

    if (entry.readOnly) {
        await expect(input).toHaveAttribute('readonly', '');
        return;
    }
    if (entry.disabled) {
        await expect(form.locator(`[name="${name}"]`).first()).toBeDisabled();
        return;
    }
    if (entry.requires && !(await features(page)).includes(entry.requires)) {
        // Locked: a text field is readonly, anything else disabled (paywall.js)
        if (['radio', 'checkbox', 'select'].includes(entry.kind)) await expect(input).toBeDisabled();
        else await expect(input).toHaveAttribute('readonly', '');
        return;
    }

    await enterAll(form, inventory, entry.with);
    await enterAll(form, inventory, entry.valid.with);
    await enter(form, inventory, name, entry.valid.value);

    if (entry.kind === 'radio') await expect(form.locator(`[name="${name}"][value="${entry.valid.value}"]`)).toBeChecked();
    else if (entry.kind === 'checkbox') await expect(input).toBeChecked({ checked: entry.valid.value });
    else await expect(input).toHaveValue(entry.valid.shows ?? entry.valid.value);
    expect(await isValid(input), `${name} is valid`).toBe(true);

    for (const [other, value] of Object.entries(entry.dependent ?? {})) await expect(control(form, other)).toHaveValue(value);
    for (const other of entry.enables ?? []) await expect(control(form, other)).toBeEnabled();
    for (const [other, key] of Object.entries(entry.messages ?? {})) {
        await expect.poll(() => control(form, other).evaluate((el) => el.validationMessage)).toMatch(pattern('en', key));
    }
    if (entry.sums) {
        const number = async (n) => Number((await control(form, n).inputValue()).replace(/,/g, ''));
        const [a, b] = entry.sums;
        expect((await number(a)) + (await number(b))).toBe(Number(String(entry.valid.value).replace(/,/g, '')));
    }
}

async function checkInvalid(page, cfg, inventory, entry) {
    const { form, name } = await prepare(page, cfg, entry);
    const input = control(form, name);
    await enterAll(form, inventory, entry.with);
    await enterAll(form, inventory, entry.invalid.with);
    await enter(form, inventory, name, entry.invalid.value);

    if (entry.invalid.key) {
        await expect.poll(() => input.evaluate((el) => el.validationMessage)).toMatch(pattern('en', entry.invalid.key));
    } else {
        await expect.poll(() => input.evaluate((el, flag) => el.validity[flag], entry.invalid.validity)).toBe(true);
    }

    // Run, from another tab: the field's tab opens and nothing is sent
    if (entry.tab) await openTabOf(page, entry.tab === 'panel-demographics' ? 'panel-assets' : 'panel-demographics');
    const sent = [];
    page.on('request', (request) => { if (new URL(request.url()).pathname.startsWith(cfg.api)) sent.push(request.url()); });
    await page.locator(cfg.submit).click();
    if (entry.tab) await expect(page.locator(`[role="tab"][aria-controls="${entry.tab}"]`)).toHaveAttribute('aria-selected', 'true');
    expect(await form.evaluate((el) => el.checkValidity()), 'the form refuses to submit').toBe(false);
    expect(sent, 'no run was started').toEqual([]);
}

async function checkRows(page, cfg, rows) {
    await cfg.open(page);
    const all = page.locator(rows.row);
    await expect(all).toHaveCount(rows.initial);
    await addRows(page, rows, rows.max);
    if (rows.atMax === 'disabled') await expect(page.locator(rows.add)).toBeDisabled();
    else await expect(page.locator(rows.add)).toBeHidden();
    await all.nth(rows.max - 1).locator(rows.remove).click();
    await expect(all).toHaveCount(rows.max - 1);
    await expect(page.locator(rows.add)).toBeEnabled();
    await expect(page.locator(rows.add)).toBeVisible();
}

// One test per entry (and per invalid sample, and per row type), named by field, so a failure names it.
// cfg: { open(page), form, submit, api }
export function defineFieldTests(test, inventory, cfg) {
    const as = (entry, body) => (entry.tier === 'free'
        ? async ({ freePage }) => body(freePage)
        : async ({ plusPage }) => body(plusPage));

    for (const entry of inventory) {
        test(`${entry.name}`, as(entry, (page) => checkValid(page, cfg, inventory, entry)));
        if (entry.invalid) test(`${entry.name}: invalid`, as(entry, (page) => checkInvalid(page, cfg, inventory, entry)));
    }
    const rowTypes = [...new Set(inventory.filter((e) => e.rows).map((e) => e.rows))];
    for (const rows of rowTypes) test(`rows: ${rows.label}`, async ({ plusPage }) => checkRows(plusPage, cfg, rows));
}

// Every input the visitor can use, given its inventory's valid sample, with every row type at its most (#174's round trip).
// A numbered row's plain numbers go up by its place, so rows that swapped would show. Fields that depend on others may end
// up out of range together; a saved file keeps those too.
export async function fillInventory(page, cfg, inventory) {
    const form = page.locator(cfg.form);
    const can = await features(page);
    const filled = [];
    for (const rows of new Set(inventory.filter((e) => e.rows).map((e) => e.rows))) {
        await openTabOf(page, rows.tab);
        if (await page.locator(rows.add).isEnabled() && await page.locator(rows.add).isVisible()) await addRows(page, rows, rows.max);
    }
    for (const entry of inventory) {
        if (entry.readOnly || entry.disabled || (entry.requires && !can.includes(entry.requires))) continue;
        if (entry.tab) await openTabOf(page, entry.tab);
        for (let i = 0; i < (entry.rows ? await page.locator(entry.rows.row).count() : 1); i++) {
            const name = rowName(entry.name, i);
            for (const [other, value] of [...(entry.with ?? []), ...(entry.valid.with ?? [])]) await enter(form, inventory, rowName(other, i), value);
            // The basis and gain are Plus's, the totals Free's; the other pair is hidden
            if (!await control(form, name).first().isVisible()) continue;
            const { value } = entry.valid;
            await enter(form, inventory, name, entry.rows && entry.kind === 'number' ? String(Number(value) + i) : value);
            filled.push(name);
        }
    }
    return filled;
}

// Every named control's value (a tick, or the chosen radio's value), by name; rows show by their numbered names
export function formState(page, cfg) {
    return page.locator(cfg.form).evaluate((form) => {
        const state = {};
        for (const el of form.elements) {
            if (!el.name || !el.matches('input, select, textarea')) continue;
            if (el.type === 'radio') state[el.name] = el.checked ? el.value : state[el.name];
            else state[el.name] = el.type === 'checkbox' ? el.checked : el.value;
        }
        return state;
    });
}

// The coverage guard's view: every row type at its most, then the name of every control in the form. `enabled` are the
// names a visitor can use (each must have an entry); `all` includes disabled ones (each entry must name one of them).
export async function formNames(page, cfg, inventory) {
    await cfg.open(page);
    const rowTypes = [...new Set(inventory.filter((e) => e.rows).map((e) => e.rows))];
    for (const rows of rowTypes) await addRows(page, rows, rows.max);
    return page.locator(cfg.form).evaluate((form) => {
        const named = [...form.elements].filter((el) => el.name && el.matches('input, select, textarea'));
        const unique = (list) => [...new Set(list.map((el) => el.name))];
        return { enabled: unique(named.filter((el) => !el.disabled)), all: unique(named) };
    });
}

export function coverage(inventory, names) {
    return {
        missing: names.enabled.filter((name) => !entryFor(inventory, name)),
        stale: inventory.filter((entry) => !names.all.some((name) => matches(entry.name, name))).map((entry) => entry.name),
    };
}
