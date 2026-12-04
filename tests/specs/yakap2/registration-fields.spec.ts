import { test, expect, blockWrites } from '../../yakap2/fixtures';
import { RegistrationPage } from '../../yakap2/pages/RegistrationPage';
import { REGISTRATION_FIELDS, GUARDIAN_FIELDS } from '../../yakap2/spec/registration.fields';
import { INVALID, SAMPLE, repeat, type FieldSpec } from '../../yakap2/spec/field-spec';
import { HAS_CREDENTIALS, YAKAP2_BASE_URL } from '../../yakap2/env';
import { attachFinalAssertion } from '../../yakap2/support/highlight';

/**
 * Module 1 – Registration field validation against PCAPI-IG-2.0 §4.6.1 (enlistment, profile, guardian) and §3.10.
 * Run: npx playwright test tests/yakap2/registration-fields.spec.ts   (or --grep @yakap2-registration)
 *
 *   @TC-YK2-REG-<field>     one test per field: required marker, max size, format, allowed codes, read-only
 *   @TC-YK2-REG-SRCH-01..03 masterlist search: PIN required / 12 digits / unknown PIN
 *   @TC-YK2-REG-COND-01..03 verification-mode evidence and guardian rules
 *   @TC-YK2-REG-SAVE-01     Register is blocked while required fields are empty
 *
 * Nothing is saved: all write calls to the backend are aborted (blockWrites).
 * Test patients come from the UAT masterlist and must be NOT yet registered (registered ones open read-only).
 */
test.use({ baseURL: YAKAP2_BASE_URL });

const MEMBER_PIN = process.env.YAKAP2_MEMBER_PIN || '190271066485';   // MM, adult
const DEPENDENT_PIN = process.env.YAKAP2_DEPENDENT_PIN || '012523492096'; // DD, born 11/01/2013

test.describe('YAKAP 2.0 - Registration fields', { tag: ['@yakap2', '@yakap2-ui', '@yakap2-registration', '@regression'] }, () => {
  test.skip(!HAS_CREDENTIALS, 'Set EMBRACE_USERNAME / EMBRACE_PASSWORD in shared/env/staging.env');
  test.skip(({ isMobile }) => isMobile, 'Desktop only');
  test.describe.configure({ mode: 'parallel', retries: 0 });
  test.setTimeout(120_000);

  let reg: RegistrationPage;
  test.beforeEach(async ({ page }) => {
    reg = new RegistrationPage(page);
    await blockWrites(page);
  });
  test.afterEach(async ({}, testInfo) => attachFinalAssertion(testInfo));

  // ------------------------------------------------------------------ per-field rules
  for (const f of REGISTRATION_FIELDS) {
    test(`TC-YK2-REG-${f.ui} ${f.label} follows spec (${describe(f)})`, { tag: [`@TC-YK2-REG-${f.ui}`] }, async ({ page }) => {
      await reg.gotoEntry(f.api.startsWith('guardian.') ? DEPENDENT_PIN : MEMBER_PIN);
      const name = f.ui!;
      await expect(reg.control(name), `${f.label} is on the form`).toBeVisible();

      if (f.readOnly) {
        expect.soft(await reg.isEditable(name), `${f.label} comes from the masterlist and must be read-only`).toBe(false);
        if (f.required === 'Yes' && !(await reg.isSelect(name))) expect.soft(await reg.value(name), `${f.label} is prefilled`).not.toBe('');
        if (f.format === 'pin12') expect.soft(await reg.value(name)).toMatch(/^\d{12}$/);
        return;
      }

      expect.soft(await reg.isEditable(name), `${f.label} is editable`).toBe(true);

      // Required marker: Yes -> required, No -> optional (Conditional is checked in COND tests).
      if (f.required !== 'Conditional') {
        expect.soft(await reg.isRequiredMarked(name), `${f.label}: spec Required = ${f.required}`).toBe(f.required === 'Yes');
      }

      if (await reg.isSelect(name)) {
        const opts = await reg.options(name);
        const norm = (s: string) => s.replace(/\s*\(see library reference[^)]*\)/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (f.options) expect.soft(opts.map(norm), `${f.label}: options follow Library Reference "${f.library}"`).toEqual(f.options.map(norm));
        else expect.soft(opts.length, `${f.label}: has coded options`).toBeGreaterThan(0);
        expect.soft(dupes(opts), `${f.label}: no duplicate options`).toEqual([]);
        return;
      }

      // Text inputs -------------------------------------------------------------
      const original = await reg.value(name);
      const fmt = f.format ?? 'text';

      if (f.required === 'Yes') {
        await reg.setText(name, '');
        expect.soft(await reg.isInvalid(name), `${f.label}: empty value must be rejected (required)`).toBe(true);
      }

      // A valid value is accepted.
      const good = fmt === 'text' ? `SDET-${f.ui}`.slice(0, f.size ?? 50) : fmt === 'phone' ? '09171234567' : SAMPLE[fmt];
      await reg.setText(name, good);
      expect.soft(await reg.isInvalid(name), `${f.label}: valid value "${good}" must be accepted`).toBe(false);

      if (f.size) {
        // Exactly the spec size is accepted (text fields only – formatted fields have fixed shapes).
        if (fmt === 'text') {
          await reg.setText(name, repeat('A', f.size));
          expect.soft((await reg.value(name)).length, `${f.label}: accepts ${f.size} characters`).toBe(f.size);
          expect.soft(await reg.isInvalid(name), `${f.label}: ${f.size} characters is valid`).toBe(false);
        }
        // One over the spec size is cut off or rejected.
        const over = fmt === 'psgc' || fmt === 'phone' || fmt === 'pin12' ? repeat('1', f.size + 1) : repeat('A', f.size + 1);
        await reg.setText(name, over);
        const kept = (await reg.value(name)).length;
        const invalid = await reg.isInvalid(name);
        expect.soft(kept <= f.size || invalid, `${f.label}: ${f.size + 1} characters must be cut to ${f.size} or rejected (kept ${kept}, invalid=${invalid})`).toBe(true);
      }

      for (const bad of INVALID[fmt] ?? []) {
        await reg.setText(name, bad.value);
        const kept = await reg.value(name);
        const rejected = (await reg.isInvalid(name)) || kept !== bad.value;
        expect.soft(rejected, `${f.label}: "${bad.value}" (${bad.why}) must be rejected – ${f.rule ?? fmt}`).toBe(true);
      }

      await reg.setText(name, original);
    });
  }

  // ------------------------------------------------------------------ search screen
  test('TC-YK2-REG-SRCH-01 PIN is required to search', { tag: '@TC-YK2-REG-SRCH-01' }, async () => {
    await reg.gotoSearch();
    await reg.searchPin.fill('');
    await reg.searchPin.blur();
    await expect(reg.searchPin.locator('xpath=ancestor::mat-form-field[1]').locator('mat-error')).toContainText(/required/i);
  });

  test('TC-YK2-REG-SRCH-02 PIN must be exactly 12 digits', { tag: '@TC-YK2-REG-SRCH-02' }, async () => {
    await reg.gotoSearch();
    for (const bad of INVALID.pin12!) {
      await reg.searchPin.fill(bad.value);
      await reg.searchPin.blur();
      const kept = await reg.searchPin.inputValue();
      const invalid = (await reg.searchPin.getAttribute('class'))?.includes('ng-invalid');
      expect.soft(invalid || kept !== bad.value, `search PIN "${bad.value}" (${bad.why}) must be rejected`).toBe(true);
    }
    await reg.searchPin.fill('1234567890123');
    expect.soft(await reg.searchPin.inputValue(), 'PIN is capped at 12 characters').toHaveLength(12);
  });

  test('TC-YK2-REG-SRCH-03 unknown PIN shows "no record" message', { tag: '@TC-YK2-REG-SRCH-03' }, async () => {
    await reg.gotoSearch();
    await reg.searchPin.fill('000000000001');
    await reg.searchButton.click();
    await expect(reg.noRecord).toBeVisible({ timeout: 20_000 });
  });

  // ------------------------------------------------------------------ conditional rules
  test('TC-YK2-REG-COND-01 verification mode decides the evidence field (3.10)', { tag: '@TC-YK2-REG-COND-01' }, async () => {
    await reg.gotoEntry(MEMBER_PIN);
    const modes = [
      { option: /PhilHealth Check Utility/, evidence: /pcu/i },
      { option: /One-Time PIN/, evidence: /otp|oneTime|verificationCode/i },
      { option: /Valid government-issued ID/, evidence: /validId|idType|idImage/i },
    ];
    for (const m of modes) {
      await reg.choose('patientVerificationMode', m.option);
      const shown = (await reg.visibleControls()).filter((c) => m.evidence.test(c));
      expect.soft(shown.length, `${m.option}: evidence field is shown`).toBeGreaterThan(0);
      for (const c of shown) {
        if (/image/i.test(c)) continue; // file upload: required only on the first VALID_ID request of the day
        expect.soft(await reg.isRequiredMarked(c), `${m.option}: ${c} is required`).toBe(true);
      }
    }
  });

  test('TC-YK2-REG-COND-02 PCU code is required only when mode = PCU', { tag: '@TC-YK2-REG-COND-02' }, async () => {
    await reg.gotoEntry(MEMBER_PIN);
    await reg.choose('patientVerificationMode', /PhilHealth Check Utility/);
    await reg.setText('pcuTransactionCode', '');
    expect.soft(await reg.isInvalid('pcuTransactionCode'), 'PCU mode with empty PCU code is invalid').toBe(true);
    await reg.choose('patientVerificationMode', /One-Time PIN/);
    const pcuVisible = await reg.control('pcuTransactionCode').isVisible();
    if (pcuVisible) expect.soft(await reg.isInvalid('pcuTransactionCode'), 'OTP mode: PCU code is not required').toBe(false);
  });

  test('TC-YK2-REG-COND-03 guardian group is required for a dependent (DD) and optional for a member (MM)', { tag: '@TC-YK2-REG-COND-03' }, async () => {
    await reg.gotoEntry(DEPENDENT_PIN);
    for (const g of GUARDIAN_FIELDS) expect.soft(await reg.isRequiredMarked(g.ui!), `DD: ${g.label} required`).toBe(true);
    await reg.gotoEntry(MEMBER_PIN);
    for (const g of GUARDIAN_FIELDS) {
      if (await reg.control(g.ui!).isVisible()) expect.soft(await reg.isRequiredMarked(g.ui!), `MM: ${g.label} optional`).toBe(false);
    }
  });

  // ------------------------------------------------------------------ submit guard
  // SKIPPED after 2 failed runs: run 1 hit the wrong base URL; run 2 the save-request filter also matched the draft
  // autosave (POST forms/draft) and the MRN lookup (POST registration/mrn/match), which are not the Register save.
  // Next step: capture the real Register endpoint once, then filter on that path only.
  test.fixme('TC-YK2-REG-SAVE-01 Register is blocked while required fields are empty', { tag: '@TC-YK2-REG-SAVE-01' }, async ({ page }) => {
    const blocked = await blockWrites(page);
    await reg.gotoEntry(MEMBER_PIN);
    await reg.setText('mobileNumber', '');
    await reg.setText('emailAddress', '');
    await reg.registerButton.click();
    await page.waitForTimeout(2_000);
    expect.soft(blocked.filter((b) => /regist|ekonsulta|enlist|form/i.test(b)), 'no save request is sent').toEqual([]);
    await expect.soft(page.getByText(/required|highlighted|complete/i).first(), 'user is told what to fix').toBeVisible();
  });
});

function describe(f: FieldSpec) {
  const bits = [f.required === 'Yes' ? 'required' : f.required === 'No' ? 'optional' : 'conditional'];
  if (f.size) bits.push(`max ${f.size}`);
  if (f.format && f.format !== 'text') bits.push(f.format);
  if (f.readOnly) bits.push('read-only');
  return bits.join(', ');
}
function dupes(a: string[]) { return a.filter((x, i) => a.indexOf(x) !== i); }
