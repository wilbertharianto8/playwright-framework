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
export { expect } from '@playwright/test';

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
