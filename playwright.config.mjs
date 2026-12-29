import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './browser-tests', testMatch: '**/*.spec.mjs', timeout: 30000, use: { baseURL: 'http://127.0.0.1:18766', browserName: 'chromium', headless: true }, webServer: { command: 'node browser-tests/server.mjs', url: 'http://127.0.0.1:18766', reuseExistingServer: !process.env.CI, timeout: 30000 } });
