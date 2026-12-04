import { test, expect, creds } from '../fixtures';

test.describe('Login', () => {
  test.beforeEach(async ({ loginPage }) => loginPage.open());

  test('TC-LOGIN-01 valid user can log in @smoke @regression', async ({ loginPage, inventoryPage }) => {
    await loginPage.login(creds.user, creds.pass);
    await expect(inventoryPage.title).toHaveText('Products');
  });

  test('TC-LOGIN-02 wrong password shows error @regression', async ({ loginPage }) => {
    await loginPage.login(creds.user, 'wrong_password');
    await expect(loginPage.error).toContainText('do not match');
  });

  test('TC-LOGIN-03 locked user is blocked @regression', async ({ loginPage }) => {
    await loginPage.login('locked_out_user', creds.pass);
    await expect(loginPage.error).toContainText('locked out');
  });
});
