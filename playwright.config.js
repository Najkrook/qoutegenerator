import { defineConfig } from 'playwright/test';

const baseURL = 'http://127.0.0.1:4175';

export default defineConfig({
    testDir: './tests/e2e',
    testMatch: '**/*.pw.js',
    outputDir: './output/playwright/test-results',
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: 'list',
    use: {
        baseURL,
        browserName: 'chromium',
        viewport: { width: 1440, height: 900 },
        serviceWorkers: 'block',
        trace: 'retain-on-failure'
    },
    webServer: {
        command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
        url: baseURL,
        reuseExistingServer: false,
        timeout: 60_000,
        env: { BROWSER: 'none' }
    }
});
