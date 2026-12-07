import fs from 'node:fs';
import path from 'node:path';
import { test as base, type Browser, type BrowserContextOptions, type Page, type TestInfo, type WorkerInfo } from '@playwright/test';

export interface WorkerLoginOptions {
  /** Short app name, used in the saved-session file name. */
  app: string;
  baseURL: string;
  /** Logs in on a fresh page. parallelIndex lets each worker pick its own account. */
  login: (page: Page, parallelIndex: number) => Promise<void>;
  /** Path (relative to baseURL) of a page that only loads when signed in. Default: 'home'. */
  homePath?: string;
}

/** Saved sessions live outside test-results so they survive between runs. */
const AUTH_DIR = path.resolve('.auth');
/** Re-login when the saved session is older than this (hours). YAKAP2_AUTH_MAX_AGE_H overrides. */
const MAX_AGE_MS = Number(process.env.YAKAP2_AUTH_MAX_AGE_H || 8) * 3_600_000;
/** YAKAP2_FRESH_PAGE=true: new browser context per test (slower, but per-test trace/video). */
const FRESH_PAGE = process.env.YAKAP2_FRESH_PAGE === 'true';

/** Device settings of the project (viewport, user agent...) for contexts made in worker scope. */
function deviceOptions(workerInfo: WorkerInfo, baseURL: string): BrowserContextOptions {
  const u = workerInfo.project.use as BrowserContextOptions;
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, timezoneId, ignoreHTTPSErrors } = u;
  return { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, timezoneId, ignoreHTTPSErrors, baseURL };
}

async function isSignedIn(page: Page, homePath: string) {
  await page.goto(homePath);
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
  return !/sign-in/.test(page.url());
}

/**
 * A `test` that starts every test already signed in, with as few logins and page loads as possible:
 *  - The session (cookies + localStorage) is saved to .auth/<app>-<n>.json and reused across runs
 *    while it still works; a real login only happens when it has expired.
 *  - Each worker keeps one browser page for all its tests (no new context + app bootstrap per test).
 *    Routes are cleared after each test. Set YAKAP2_FRESH_PAGE=true to go back to a page per test.
 */
export function testWithWorkerLogin({ app, baseURL, login, homePath = 'home' }: WorkerLoginOptions) {
  return base.extend<object, { workerStorageState: string; workerPage: Page }>({
    storageState: ({ workerStorageState }, use) => use(workerStorageState),

    workerStorageState: [
      async ({ browser }, use, workerInfo) => {
        const file = path.join(AUTH_DIR, `${app}-${workerInfo.parallelIndex}.json`);
        await ensureSession(browser, file, deviceOptions(workerInfo, baseURL), homePath, (p) => login(p, workerInfo.parallelIndex));
        await use(file);
      },
      { scope: 'worker', timeout: 120_000 },
    ],

    workerPage: [
      async ({ browser, workerStorageState }, use, workerInfo) => {
        const context = await browser.newContext({ ...deviceOptions(workerInfo, baseURL), storageState: workerStorageState });
        const page = await context.newPage();
        await use(page);
        await context.close().catch(() => {}); // trace artifacts of worker contexts may already be cleaned up
      },
      { scope: 'worker' },
    ],

    // Only replace the built-in page when sharing; otherwise it would still build a context per test.
    ...(FRESH_PAGE ? {} : {
      page: async ({ workerPage }: { workerPage: Page }, use: (p: Page) => Promise<void>, testInfo: TestInfo) => {
        await use(workerPage);
        if (testInfo.status !== testInfo.expectedStatus) {
          const shot = await workerPage.screenshot({ fullPage: true }).catch(() => null);
          if (shot) await testInfo.attach('screenshot', { body: shot, contentType: 'image/png' });
        }
        await workerPage.unrouteAll({ behavior: 'ignoreErrors' });
      },
    }),
  });
}

/** Reuses the saved session if it is recent and still signed in; otherwise logs in and saves it. */
async function ensureSession(browser: Browser, file: string, opts: BrowserContextOptions, homePath: string, login: (p: Page) => Promise<void>) {
  const recent = fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < MAX_AGE_MS;
  const context = await browser.newContext({ ...opts, storageState: recent ? file : undefined });
  try {
    const page = await context.newPage();
    if (recent && (await isSignedIn(page, homePath))) return;
    await context.clearCookies();
    await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* not on app origin yet */ } }).catch(() => {});
    await login(page);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await context.storageState({ path: file });
  } finally {
    await context.close().catch(() => {});
  }
}
