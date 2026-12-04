import fs from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Local secrets (git-ignored .env, KEY=value per line). In GitHub Actions they come from repository secrets.
if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './tests/specs',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results/results.json' }],
    ['./tests/progress-reporter.ts'],
  ],
  use: {
    baseURL: process.env.BASE_URL || 'https://www.saucedemo.com',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /yakap2-api\// },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: /yakap2(-api)?\// },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /yakap2(-api)?\// },
    // YAKAP 2.0 PCAPI tests: plain HTTP, no browser.
    { name: 'api', testMatch: /yakap2-api\/.*\.spec\.ts/ },
  ],
});
