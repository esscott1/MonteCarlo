// Checks Social Security's adjustment shape (wwwroot/social-security-shape.js; run by ci.yml: node --test), which the
// Scenario runner, Gordon and Play the game's advisor share: the share of the benefit at 67 a claim at another age gets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const wwwroot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot');
const context = { window: {} };
vm.runInNewContext(readFileSync(join(wwwroot, 'social-security-shape.js'), 'utf8'), context);
const { SocialSecurityShape: Shape } = context.window;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} is not ${expected}`);

test('62, 67 and 70 get 70%, 100% and 124%', () => {
    close(Shape.shareAtMonths(62 * 12), 0.7);
    close(Shape.shareAtMonths(67 * 12), 1);
    close(Shape.shareAtMonths(70 * 12), 1.24);
});

test('between them: 5/12% a month before 64, 5/9% a month from 64 to 67, 2/3% a month after', () => {
    close(Shape.shareAtMonths(63 * 12), 0.75);
    close(Shape.shareAtMonths(64 * 12), 0.8);
    close(Shape.shareAtMonths(65 * 12), 1 - 24 * 5 / 900);
    close(Shape.shareAtMonths(66 * 12), 1 - 12 * 5 / 900);
    close(Shape.shareAtMonths(66 * 12 + 11), 1 - 5 / 900);
    close(Shape.shareAtMonths(68 * 12), 1.08);
    close(Shape.shareAtMonths(69 * 12 + 6), 1.2);
});

test('it never falls as the age rises, and stays put outside 62 to 70', () => {
    for (let months = 62 * 12; months < 70 * 12; months++) assert.ok(Shape.shareAtMonths(months + 1) > Shape.shareAtMonths(months), String(months));
    close(Shape.shareAtMonths(50 * 12), 0.7);
    close(Shape.shareAtMonths(80 * 12), 1.24);
});

test('a start date is read as the age in whole months on it', () => {
    close(Shape.shareOnDate('1969-07-07', '2031-07-07'), 0.7);          // the 62nd birthday
    close(Shape.shareOnDate('1969-07-07', '2036-07-07'), 1);            // the 67th
    close(Shape.shareOnDate('1969-07-07', '2039-07-07'), 1.24);         // the 70th
    close(Shape.shareOnDate('1969-07-07', '2036-07-06'), 1 - 5 / 900);  // a day short of 67: 66 and 11 months
    close(Shape.shareOnDate('1969-07-07', '2036-08-06'), 1);            // still 67 and 0 months
    close(Shape.shareOnDate('1969-07-07', '2036-08-07'), 1 + 0.24 / 36);
});

test('a start before 62 or after 70 is held to them', () => {
    close(Shape.shareOnDate('1969-07-07', '2029-01-01'), 0.7);
    close(Shape.shareOnDate('1969-07-07', '2045-01-01'), 1.24);
});
