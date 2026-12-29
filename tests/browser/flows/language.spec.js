// Switching to Spanish shows every static text's Spanish from es.json, and switching back restores the English the
// page started with (spec User Story 2, scenario 4). The English source of static text is the HTML itself (i18n.js
// captures it), so English is compared with what the page showed before switching, never with literals or en.json.
import { test, expect, raw, hasPlaceholder, normalise } from '../support/fixtures.js';
import { setLanguage } from '../support/pages.js';

const PAGES = ['/', '/index.html', '/optimal.html', '/model-info.html'];

// Every visible element with a data-i18n key (its text) or a data-i18n-<attribute> key (that attribute), by position
// in the page, so the same element can be compared before and after
const shown = (page) => page.evaluate(() => {
    const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    const out = [];
    document.querySelectorAll('*').forEach((el, index) => {
        for (const { name, value } of el.attributes) {
            if (name === 'data-i18n') {
                if (visible(el)) out.push({ index, key: value, where: 'text', shown: el.innerText });
            } else if (name.startsWith('data-i18n-') && !name.startsWith('data-i18n-en') && el.hasAttribute(name.slice(10))) {
                out.push({ index, key: value, where: name.slice(10), shown: el.getAttribute(name.slice(10)) });
            }
        }
    });
    return out;
});

// How the page draws each Spanish text: its markup rendered in the page (tags and entities as the browser reads them)
const rendered = (page, markup) => page.evaluate((list) => {
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-10000px;top:0;width:2000px';
    document.body.append(box);
    const out = list.map((html) => { box.innerHTML = html; return box.innerText; });
    box.remove();
    return out;
}, markup);

for (const path of PAGES) {
    test(`${path} switches to Spanish and back`, async ({ freePage: page }) => {
        await page.goto(path);
        await page.evaluate(() => window.I18n?.ready);
        await setLanguage(page, 'en');
        const english = await shown(page);
        expect(english.length).toBeGreaterThan(0);

        await setLanguage(page, 'es');
        const spanish = (await shown(page)).filter((item) => !hasPlaceholder('es', item.key));
        // A key with no Spanish, or a blank one (the page would show nothing there, and match es.json doing it)
        const missing = spanish.filter((item) => { try { return raw('es', item.key).trim() === ''; } catch { return true; } });
        expect(missing.map((m) => m.key), `keys on ${path} with no or blank Spanish`).toEqual([]);
        const expected = await rendered(page, spanish.map((item) => raw('es', item.key)));
        const wrongSpanish = spanish
            .map((item, i) => ({ ...item, expected: normalise(expected[i]) }))
            .filter((item) => normalise(item.shown) !== item.expected)
            .map((item) => `${item.key} (${item.where}): shows "${normalise(item.shown)}", expected "${item.expected}"`);
        expect(wrongSpanish, `Spanish on ${path}`).toEqual([]);

        await setLanguage(page, 'en');
        const after = new Map((await shown(page)).map((item) => [`${item.index}:${item.where}`, item]));
        const wrongEnglish = english
            .filter((item) => after.has(`${item.index}:${item.where}`))
            .filter((item) => normalise(after.get(`${item.index}:${item.where}`).shown) !== normalise(item.shown))
            .map((item) => `${item.key} (${item.where}): shows "${normalise(after.get(`${item.index}:${item.where}`).shown)}", was "${normalise(item.shown)}"`);
        expect(wrongEnglish, `English back on ${path}`).toEqual([]);
    });
}
