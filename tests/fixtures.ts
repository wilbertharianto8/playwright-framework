import { test as base } from '@playwright/test';
import { LoginPage } from './pages/LoginPage';
import { InventoryPage } from './pages/InventoryPage';

export const creds = {
  user: process.env.APP_USERNAME || 'standard_user',
  pass: process.env.APP_PASSWORD || 'secret_sauce',
};

/** Test data prefix: SDET-DDMMYY-hhmmss */
export function sdetPrefix(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `SDET-${p(d.getDate())}${p(d.getMonth() + 1)}${String(d.getFullYear()).slice(-2)}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

type Pages = { loginPage: LoginPage; inventoryPage: InventoryPage };

export const test = base.extend<Pages>({
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  inventoryPage: async ({ page }, use) => use(new InventoryPage(page)),
});
export { expect } from '@playwright/test';
