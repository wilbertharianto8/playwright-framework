import { expect, type Locator } from '@playwright/test';
import { click, fill, verify } from '../support/highlight';
import { RegistrationPage } from './RegistrationPage';
import type { Step, Trigger } from '../spec/fpe.fields';

/** FPE form URL per PIN, found once per worker. */
const formUrls = new Map<string, string>();

/**
 * Health Screening & Assessment (FPE): patient search + 6-step FPE form.
 * Control names repeat across steps (bpSystolic is in Medical History, Family History and Vital Signs),
 * so every lookup targets the visible control of the current step.
 */
export class HealthScreeningPage extends RegistrationPage {
  readonly searchBox = this.page.locator('input[formcontrolname=philHealthId]');

  async gotoSearch() {
    await this.page.goto('health-screening-assessment');
    await verify(this.searchBox, 'Health Screening search shown', (l) => expect(l).toBeVisible({ timeout: 30_000 }));
  }

  /** Searches the PIN and opens its FPE form from the Case No. link. */
  async gotoForm(pin: string) {
    // After the first search in this worker, open the form URL directly (skips search + row click).
    const known = formUrls.get(pin);
    if (known) {
      await this.page.goto(known);
      const shown = await this.control('fpeClassification').waitFor({ timeout: 20_000 }).then(() => true, () => false);
      if (shown) return;
      formUrls.delete(pin);
    }
    await this.gotoSearch();
    await fill(this.searchBox, pin);
    await click(this.page.getByRole('button', { name: 'Search', exact: true }));
    const row = this.page.locator('tbody tr', { hasText: pin }).first();
    await expect(row, `patient ${pin} is in the Health Screening list`).toBeVisible({ timeout: 30_000 });
    await click(row.locator('td').nth(1).locator('*').first());
    await this.page.waitForURL(/add-health-screening-record|health-screening/, { timeout: 45_000 });
    await verify(this.control('fpeClassification'), 'FPE form shown', (l) => expect(l).toBeVisible({ timeout: 45_000 }));
    formUrls.set(pin, this.page.url());
  }

  async step(name: Step) {
    await click(this.page.getByRole('button', { name, exact: true }));
    await this.page.waitForTimeout(800);
  }

  override control(name: string): Locator {
    return this.page.locator(`[formcontrolname="${name}"]:visible`).first();
  }

  async isVisible(name: string) {
    return (await this.page.locator(`[formcontrolname="${name}"]:visible`).count()) > 0;
  }

  /** Visible and editable (a locked field counts as not available). */
  async isAvailable(name: string) {
    return (await this.isVisible(name)) && (await this.isEditable(name));
  }

  async isMultiSelect(name: string) {
    return this.control(name).evaluate((e) => e.getAttribute('aria-multiselectable') === 'true' || e.classList.contains('mat-mdc-select-multiple'));
  }

  /** Text of each mat-radio-button in a radio group. */
  async radioOptions(name: string) {
    return (await this.control(name).locator('mat-radio-button').allInnerTexts()).map((s) => s.trim().split('\n')[0].trim());
  }

  async trigger(t: Trigger | Trigger[]) {
    if (Array.isArray(t)) { for (const x of t) await this.trigger(x); return; }
    // Fail fast (no actionTimeout is configured): a missing trigger must not burn the whole test timeout.
    const timeout = 5_000;
    if (t.kind === 'select') {
      await this.control(t.ui).click({ timeout });
      const opt = this.page.locator('mat-option').filter({ hasText: t.option }).first();
      try { await opt.click({ timeout }); } catch (e) { await this.page.keyboard.press('Escape'); throw e; }
      return;
    }
    if (t.kind === 'checkbox') {
      const labels = await this.checkboxLabels();
      const i = labels.findIndex((l) => (typeof t.option === 'string' ? l === t.option : t.option.test(l)));
      if (i < 0) throw new Error(`checkbox ${t.option} not on screen`);
      await this.page.locator('mat-checkbox:visible').nth(i).locator('input').check({ force: true, timeout });
      await this.page.waitForTimeout(500);
      return;
    }
    if (t.kind === 'radio') {
      await this.control(t.ui).locator('mat-radio-button').filter({ hasText: t.option }).first().locator('input').check({ force: true, timeout });
    } else {
      await this.page.locator(`input[formcontrolname="${t.ui}"][value="${t.option}"]`).check({ force: true, timeout });
    }
    await this.page.waitForTimeout(500);
  }

  /** Labels of the disease checkboxes on the current step (the "None" box included): each mat-checkbox sits in a <label> card. */
  async checkboxLabels() {
    return this.page.locator('mat-checkbox:visible').evaluateAll((els) =>
      els.map((e) => {
        const card = e.closest('label')?.cloneNode(true) as HTMLElement | undefined;
        card?.querySelectorAll('mat-icon').forEach((i) => i.remove()); // icon ligature text ("masks", "biotech")
        return (card?.textContent ?? '').replace(/\s+/g, ' ').trim();
      }));
  }

  /** Value of a read-only input that has a label but no form control (patient's own field, not the guardian's). null when not on the step. */
  async displayValue(label: string) {
    return this.page.locator('mat-label:visible').evaluateAll((els, label) => {
      for (const l of els) {
        if (l.textContent?.trim() !== label) continue;
        const id = l.closest('label')?.getAttribute('for');
        const input = id ? (document.getElementById(id) as HTMLInputElement | null) : null;
        if (!input || /^guardian/.test(input.getAttribute('formcontrolname') ?? '')) continue;
        return input.value.trim();
      }
      return null;
    }, label);
  }

  async checkbox(label: string | RegExp) {
    return this.page.locator('mat-checkbox:visible').filter({ hasText: label }).first();
  }
}
