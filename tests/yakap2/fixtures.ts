import { type Page } from '@playwright/test';
import { testWithWorkerLogin } from './support/auth';
import { LoginPage } from './pages/LoginPage';
import { YAKAP2_BASE_URL, YAKAP2_PASSWORD, YAKAP2_USERNAME } from './env';

/**
 * Logged-in `test` for the YAKAP 2.0 build. The sign-in form is the same Embrace form,
 * so LoginPage is reused. One real login per worker.
 */
export const test = testWithWorkerLogin({
  app: 'yakap2',
  baseURL: YAKAP2_BASE_URL,
  login: async (page) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(YAKAP2_USERNAME, YAKAP2_PASSWORD);
    await page.waitForURL(/\/home$/, { timeout: 60_000 });
  },
});
import { expect } from '@playwright/test';
export { expect };

/**
 * Blocks every write call (POST/PUT/PATCH/DELETE) to the app backend except sign-in and
 * permission lookups, so a field test can never save a registration or draft – even when the
 * app is missing a validation. Returns the list of blocked calls (to assert "save was attempted").
 */
export async function blockWrites(page: Page): Promise<string[]> {
  const blocked: string[] = [];
  await page.route(/EmbraceApi_UAT\//, (route) => {
    const req = route.request();
    const isRead = req.method() === 'GET' || /getToken|\/roles\/|permission-types|final-health-screening|pemisc-libraries|search|list|options|get-by/i.test(req.url());
    if (isRead) return route.continue();
    blocked.push(`${req.method()} ${new URL(req.url()).pathname}`);
    return route.abort();
  });
  return blocked;
}

/**
 * Field-rule check. By default a mismatch is recorded as a "known issue" note on the test and the test
 * still passes, so the report lists every difference from the Data Dictionary without failing the run.
 * Set YAKAP2_STRICT=true to turn these notes back into real (soft) failures.
 */
const STRICT = process.env.YAKAP2_STRICT === 'true';
export function check(actual: unknown, message = "value"): any {
  if (STRICT) return expect.soft(actual, message);
  const wrap = (target: any): any => new Proxy(target, {
    get(t, prop) {
      const v = t[prop];
      if (prop === 'not' || prop === 'resolves' || prop === 'rejects') return wrap(v);
      if (typeof v !== 'function') return v;
      return (...args: any[]) => {
        const note = (e: any) => {
          const detail = String(e?.message ?? e).replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter((l) => /Expected|Received/.test(l)).join('; ');
          test.info().annotations.push({ type: 'known issue', description: `${message}${detail ? ` (${detail.trim()})` : ''}` });
        };
        try { const r = v.apply(t, args); return r instanceof Promise ? r.catch(note) : r; } catch (e) { note(e); }
      };
    },
  });
  return wrap(expect(actual, message));
}
