// The browser test suite (specs/021-playwright-tests). It publishes the web app to .app/ and starts it on its own port
// with fresh run-time settings, so it never touches a developer's copy (port 5091, bin/Debug) or the shared App_Data
// files, holds no secret and reaches no outside service. See CLAUDE.md and contracts/suite-interface.md.
import { defineConfig } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Made once, in the runner's main process. The config is loaded again in every worker, so the values ride on
// process.env (which the workers inherit) instead of being made again with different values.
if (!process.env.E2E_DATA_DIR) {
    process.env.E2E_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-e2e-'));
    process.env.E2E_PLUS_CODE = crypto.randomBytes(24).toString('base64url');
}

export const PORT = 5291;
export const BASE_URL = `http://127.0.0.1:${PORT}`;
const dataDir = process.env.E2E_DATA_DIR;
const appDir = path.join(here, '.app');
const project = path.join(here, '..', '..', 'MonteCarloSimulation.Web', 'MonteCarloSimulation.Web.csproj');

export default defineConfig({
    testDir: 'flows',
    globalSetup: './global-setup.js',
    globalTeardown: './global-teardown.js',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    // A failed test is never rerun: a flaky test is fixed, not hidden
    retries: 0,
    // Two browsers at once, everywhere. On the owner's Windows machine, 3 or more hung page loads (the page's own files
    // never answered) while the app served 128 requests at once in under a second, with or without Chromium's proxy
    // lookup; 2 passed every time, in about 18 s (measured 2026-12-28). E2E_WORKERS overrides it.
    workers: Number(process.env.E2E_WORKERS || 2),
    reporter: [['list'], ['html', { open: 'never' }]],
    // CI never writes a baseline, so a missing one fails there; locally a new layout test records its first one
    updateSnapshots: process.env.CI ? 'none' : 'missing',
    timeout: 60_000,
    use: {
        baseURL: BASE_URL,
        viewport: { width: 1280, height: 900 },
        colorScheme: 'light',
        locale: 'en-US',
        timezoneId: 'America/Denver',
        trace: 'retain-on-failure',
        screenshot: 'on',
        // A step that can't happen fails in 10 s, not at the test's 60 s timeout
        actionTimeout: 10_000,
    },
    projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
    webServer: {
        command:
            `dotnet publish "${project}" -c Release -o "${appDir}" --nologo -v q && ` +
            `dotnet "${path.join(appDir, 'MonteCarloSimulation.Web.dll')}" --urls ${BASE_URL}`,
        url: `${BASE_URL}/`,
        reuseExistingServer: false,
        timeout: 240_000,
        stdout: 'ignore',
        stderr: 'pipe',
        env: {
            ASPNETCORE_ENVIRONMENT: 'Production',
            ASPNETCORE_CONTENTROOT: appDir,
            SiteFlags__Path: path.join(dataDir, 'site-flags.json'),
            Visits__Path: path.join(dataDir, 'visits.json'),
            SpiaRates__Path: path.join(dataDir, 'spia-index.json'),
            // A closed local port: the SPIA index fetch fails at once and the committed seed figures are used
            SpiaRates__IndexUrl: 'http://127.0.0.1:9/',
            Tiers__Plus__AccessCode: process.env.E2E_PLUS_CODE,
            // Every test comes from this one address, and Thomas checks the plan after each answer (/api/run/check,
            // 120 an hour per address by default)
            RunCheck__PerHour: '100000',
        },
    },
});
