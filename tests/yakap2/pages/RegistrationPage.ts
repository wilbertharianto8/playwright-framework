import { expect, type Locator, type Page } from '@playwright/test';
import { click, fill, verify } from '../support/highlight';

/** Embrace Registration: masterlist search + registration entry form. */
export class RegistrationPage {
  constructor(protected readonly page: Page) {}

  // --- search screen ---
  readonly searchPin = this.page.locator('input[formcontrolname=philHealthId]');
  readonly searchButton = this.page.getByRole('button', { name: 'Search', exact: true });
  readonly noRecord = this.page.getByText('No record found on the uploaded registration masterlist', { exact: false });

  // --- entry form ---
  readonly registerButton = this.page.getByRole('button', { name: 'Register', exact: true });
  readonly registerProceedButton = this.page.getByRole('button', { name: 'Register & Proceed' });

  async gotoSearch() {
    await this.page.goto('EmbraceRegistration');
    await verify(this.searchPin, 'Registration search shown', (l) => expect(l).toBeVisible({ timeout: 30_000 }));
  }

  /** Opens the entry form directly (same URL the "Register" row action opens). */
  async gotoEntry(pin: string, effYear = new Date().getFullYear()) {
    await this.page.goto(`EmbraceRegistration/entry?pin=${pin}&effyear=${effYear}`);
    await verify(this.control('pin'), 'Registration form shown', (l) => expect(l).toHaveValue(pin, { timeout: 45_000 }));
  }

  /** Element bound to a reactive-form control (input, textarea or mat-select). */
  control(name: string): Locator {
    return this.page.locator(`[formcontrolname="${name}"]`).first();
  }

  /** Visible error text inside the control's form field. */
  error(name: string): Locator {
    return this.control(name).locator('xpath=ancestor::mat-form-field[1]').locator('mat-error');
  }

  async isSelect(name: string) {
    return (await this.control(name).evaluate((e) => e.tagName.toLowerCase())) === 'mat-select';
  }

  async isRequiredMarked(name: string) {
    return this.control(name).evaluate((e: any) => !!(e.required || e.getAttribute('aria-required') === 'true' || e.getAttribute('required') !== null));
  }

  async isEditable(name: string) {
    return this.control(name).evaluate((e: any) => !(e.disabled || e.readOnly || e.getAttribute('aria-disabled') === 'true' || e.getAttribute('readonly') !== null));
  }

  /** Angular validity of the control (ng-invalid class), after marking it touched. */
  async isInvalid(name: string) {
    const c = this.control(name);
    await c.evaluate((e: any) => e.dispatchEvent(new Event('blur', { bubbles: true })));
    await this.page.waitForTimeout(150);
    return (await c.getAttribute('class'))?.includes('ng-invalid') ?? false;
  }

  async setText(name: string, value: string) {
    const c = this.control(name);
    await fill(c, value);
    await c.blur();
  }

  async value(name: string) {
    return this.control(name).inputValue();
  }

  async options(name: string): Promise<string[]> {
    await click(this.control(name));
    const panel = this.page.locator('.mat-mdc-select-panel').last();
    await expect(panel).toBeVisible();
    const opts = (await panel.locator('mat-option').allInnerTexts()).map((s) => s.trim());
    await this.page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    return opts;
  }

  async choose(name: string, option: string | RegExp) {
    await click(this.control(name));
    await click(this.page.locator('mat-option').filter({ hasText: option }).first());
  }

  /** Clears a mat-select by choosing its empty option if any; returns false when none exists. */
  async selectedText(name: string) {
    return (await this.control(name).locator('.mat-mdc-select-value').innerText()).trim();
  }

  /** Names of controls currently visible on the form. */
  async visibleControls(): Promise<string[]> {
    return this.page.evaluate(() => Array.from(document.querySelectorAll("[formcontrolname]")).filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => e.getAttribute('formcontrolname')!));
  }
}
