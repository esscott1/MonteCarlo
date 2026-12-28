// Deletes the run's temporary data folder (playwright.config.js), so runs don't pile up folders in the OS temp folder.
import fs from 'node:fs';

export default async function globalTeardown() {
    const dir = process.env.E2E_DATA_DIR;
    if (dir && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}
