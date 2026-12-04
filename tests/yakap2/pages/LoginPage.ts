import { expect, type Page } from '@playwright/test';
import { click, fill, verify } from '../support/highlight';

/** RING EMBRACE sign-in page (Angular Material form). */
export class LoginPage {
  constructor(private readonly page: Page) {}

  readonly userId = this.page.getByRole('textbox', { name: 'User ID' });
  readonly password = this.page.getByRole('textbox', { name: 'Password' });
  readonly loginButton = this.page.getByRole('button', { name: 'Login', exact: true });
  readonly requiredErrors = this.page.getByText('This field is required');

  /** Form-level error banner, e.g. "Login failed." or "Please correct the highlighted fields." */
  formAlert(message: string) {
    return this.page.getByText(message, { exact: true });
  }

  async goto() {
    await this.page.goto('sign-in');
    await verify(this.loginButton, 'Login page shown', (l) => expect(l).toBeVisible({ timeout: 30_000 }));
  }

  async login(username: string, password: string) {
    await fill(this.userId, username);
    await fill(this.password, password);
    await click(this.loginButton);
  }

  async expectOnSignIn() {
    await expect(this.page).toHaveURL(/\/sign-in/);
    await verify(this.loginButton, 'Still on sign-in page', (l) => expect(l).toBeVisible());
  }
}
