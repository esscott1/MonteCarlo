// Expected text comes from the same translation files the pages load, never from literals in the tests, so the agent
// pipeline's wording and translation changes don't break them (FR-006).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'MonteCarloSimulation.Web', 'wwwroot', 'i18n');
const files = {
    en: JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8')),
    es: JSON.parse(fs.readFileSync(path.join(dir, 'es.json'), 'utf8')),
};

// Whitespace collapsed and trimmed, the way innerText reads after normalising
export const normalise = (s) => String(s).replace(/\s+/g, ' ').trim();

const stripTags = (s) =>
    s.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export function raw(lang, key) {
    const value = files[lang][key];
    if (value === undefined) throw new Error(`No ${lang} translation for "${key}"`);
    return value;
}

// A key's text with its tags removed and whitespace normalised
export const text = (lang, key) => normalise(stripTags(raw(lang, key)));

export const hasPlaceholder = (lang, key) => /\{[^}]+\}/.test(raw(lang, key));

// A message with {placeholders} as a pattern: the text around each placeholder exact, each placeholder anything
export function pattern(lang, key) {
    const parts = text(lang, key).split(/\{[^}]+\}/);
    return new RegExp(parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+?'));
}

export const keys = (lang) => Object.keys(files[lang]);
