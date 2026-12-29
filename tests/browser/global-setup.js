// Signs a Plus visitor in once per run with the run's own access code and saves the browser state, so every Plus test
// reuses it: /api/tier-access allows 20 attempts an hour per address. The code is never logged or written anywhere but
// the started app's environment.
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PLUS_STATE = path.join(here, '.auth', 'plus.json');

export default async function globalSetup(config) {
    const { baseURL } = config.projects[0].use;
    fs.mkdirSync(path.dirname(PLUS_STATE), { recursive: true });
    const browser = await chromium.launch();
    try {
        const context = await browser.newContext({ baseURL });
        // The cookie is Secure; Chromium accepts it from 127.0.0.1, which it treats as a secure origin
        const response = await context.request.post('/api/tier-access', {
            data: { tier: 'Plus', code: process.env.E2E_PLUS_CODE },
        });
        expect(response.status(), 'signing in with the run\'s Plus code').toBe(200);
        const me = await (await context.request.get('/api/me')).json();
        expect(me.tier, 'the visitor after signing in').toBe('Plus');
        await context.storageState({ path: PLUS_STATE });
    } finally {
        await browser.close();
    }
}
