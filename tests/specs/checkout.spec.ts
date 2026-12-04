import { test, expect, creds, sdetPrefix } from '../fixtures';

test.describe('Checkout', () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.open();
    await loginPage.login(creds.user, creds.pass);
  });

  test('TC-CART-01 add product to cart @smoke @regression', async ({ inventoryPage }) => {
    await inventoryPage.addToCart('Sauce Labs Backpack');
    await expect(inventoryPage.cartBadge).toHaveText('1');
  });

  test('TC-CHECKOUT-01 complete an order @regression', async ({ page, inventoryPage }) => {
    const tag = sdetPrefix();
    await inventoryPage.addToCart('Sauce Labs Backpack');
    await inventoryPage.openCart();
    await page.getByRole('button', { name: 'Checkout' }).click();
    await page.getByPlaceholder('First Name').fill(`${tag}-First`);
    await page.getByPlaceholder('Last Name').fill(`${tag}-Last`);
    await page.getByPlaceholder('Zip/Postal Code').fill('12345');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Finish' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible();
  });
});
