import { test, expect, check, blockWrites } from '../../yakap2/fixtures';
import { HealthScreeningPage } from '../../yakap2/pages/HealthScreeningPage';
import { FPE_CONTROLS, MEDICAL_DISEASES, type FpeControl, type Step, type Trigger } from '../../yakap2/spec/fpe.fields';
import { INVALID, SAMPLE, repeat } from '../../yakap2/spec/field-spec';
import { ddRow } from '../../yakap2/spec/dictionary';
import { HAS_CREDENTIALS, YAKAP2_BASE_URL } from '../../yakap2/env';
import { attachFinalAssertion } from '../../yakap2/support/highlight';

/**
 * Module 2 – Health Screening & Assessment (FPE) field validation against Data Dictionary Annex A
 * and Library Reference rev20261026 (spec/data/*.json).
 * Run: npm run test:yakap2 -- --grep @yakap2-fpe
 *
 * One browser page per form step (fast): every control on the step is checked inside a named
 * test.step "TC-YK2-FPE-<control>" with soft assertions, so one failing field never hides the others.
 *   @TC-YK2-FPE-STEP-1..6   per-control rules: read-only, required marker, size, format, library options,
 *                           conditional fields locked until their trigger, disease checklists (steps 2, 3)
 *   @TC-YK2-FPE-SRCH-01     search needs a PIN / case / transaction number
 *   @TC-YK2-FPE-SAVE-01     Finalize is blocked while required fields are empty (runs in step 6)
 *
 * Nothing is saved: all write calls are aborted (blockWrites). The patient must be registered and
 * have no FPE yet. Default: female adult member, so the OB-GYN step is shown.
 */
test.use({ baseURL: YAKAP2_BASE_URL });

const FPE_PIN = process.env.YAKAP2_FPE_PIN || '190271065640';
const STEPS: Step[] = ['Patient Profile', 'Medical & Surgical History', 'Family Medical History', 'Personal & Social History', 'OB-GYN History', 'Vital Signs & Measurements'];

/**
 * Sub-checks parked under the two-strike rule (CLAUDE.md). They are reported as skipped steps, not deleted.
 */
const SKIPPED: Record<string, string> = {};

/** Carried-over values the form shows as text (no form control): label on screen -> dictionary path. */
const DISPLAY: [string, string][] = [['Patient Type', 'enlistment.patient_type'], ['Gender', 'enlistment.gender'], ['Religion', 'enlistment.religion'], ['Civil Status', 'enlistment.civil_status'], ['Age', 'profile.patient_age']];

const norm = (s: string) => s.replace(/\s*\(see library reference[^)]*\)/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
const dupes = (a: string[]) => a.filter((x, i) => a.indexOf(x) !== i);
const triggers = (t?: Trigger | Trigger[]) => (t ? (Array.isArray(t) ? t : [t]) : []);

test.describe('YAKAP 2.0 - Health Screening (FPE) fields', { tag: ['@yakap2', '@yakap2-ui', '@yakap2-fpe', '@regression'] }, () => {
  test.skip(!HAS_CREDENTIALS, 'Set EMBRACE_USERNAME / EMBRACE_PASSWORD in shared/env/staging.env');
  test.skip(({ isMobile }) => isMobile, 'Desktop only');
  test.describe.configure({ mode: 'parallel', retries: 0 });
  test.setTimeout(420_000);

  let fpe: HealthScreeningPage;
  let blocked: string[];
  test.beforeEach(async ({ page }) => {
    fpe = new HealthScreeningPage(page);
    blocked = await blockWrites(page);
  });
  test.afterEach(async ({}, testInfo) => attachFinalAssertion(testInfo));

  STEPS.forEach((step, i) => {
    const controls = FPE_CONTROLS.filter((f) => f.step === step);
    test(`TC-YK2-FPE-STEP-${i + 1} ${step}: ${controls.length} fields follow the Data Dictionary`, { tag: [`@TC-YK2-FPE-STEP-${i + 1}`] }, async ({ page }) => {
      await fpe.gotoForm(FPE_PIN);
      await fpe.step(step);

      // Conditional fields are locked or hidden until their trigger is chosen.
      for (const f of controls.filter((c) => c.notApplicable)) {
        await test.step(`TC-YK2-FPE-${f.ui} ${f.label}: not applicable to an adult patient (${f.notApplicable})`, async () => {
          test.info().annotations.push({ type: 'not applicable', description: `TC-YK2-FPE-${f.ui}: ${f.notApplicable}` });
        });
      }
      for (const f of controls.filter((c) => c.showWhen && !SKIPPED[c.ui])) {
        await test.step(`TC-YK2-FPE-COND-${f.ui} locked until ${triggers(f.showWhen).map((t) => t.ui).join(' + ')}`, async () => {
          check(await fpe.isAvailable(f.ui), `${f.label} must not be available before ${triggers(f.showWhen).map((t) => t.ui).join(' + ')} is chosen`).toBe(false);
        });
      }

      for (const f of controls.filter((c) => !c.notApplicable)) {
        if (SKIPPED[f.ui]) { await test.step(`TC-YK2-FPE-${f.ui} ${f.label}: ${SKIPPED[f.ui]}`, async () => test.info().annotations.push({ type: 'fixme', description: `TC-YK2-FPE-${f.ui}: ${SKIPPED[f.ui]}` })); continue; }
        await test.step(`TC-YK2-FPE-${f.ui} ${f.label} (${describe(f)})`, async () => {
          if (f.showWhen) {
            try { await fpe.trigger(f.showWhen); } catch (e) {
              check(false, `${f.label}: trigger ${triggers(f.showWhen).map((t) => `${t.ui}=${t.option}`).join(' + ')} is not available on screen`).toBe(true);
              return;
            }
          }
          await checkControl(f);
        });
      }

      if (step === 'Medical & Surgical History' || step === 'Family Medical History') {
        const id = i === 1 ? 'MED-01' : 'FAM-01';
        await test.step(`TC-YK2-FPE-${id} disease checkboxes follow the Medical Disease library`, async () => {
          if (SKIPPED[id]) { test.info().annotations.push({ type: 'fixme', description: `TC-YK2-FPE-${id}: ${SKIPPED[id]}` }); return; }
          const labels = await fpe.checkboxLabels();
          check(dupes(labels), 'no duplicate diseases').toEqual([]);
          const shown = labels.map(norm);
          check(MEDICAL_DISEASES.filter((d) => !shown.includes(norm(d))), 'library diseases missing on screen').toEqual([]);
          check(labels.filter((l) => !MEDICAL_DISEASES.map(norm).includes(norm(l))), 'diseases on screen not in the library').toEqual([]);
        });
      }

      if (step === 'Patient Profile') {
        for (const [label, path] of DISPLAY) {
          await test.step(`TC-YK2-FPE-${path} ${label} is shown on Patient Profile`, async () => {
            const v = await fpe.displayValue(label);
            check(v, `${label} (${path}) is on Patient Profile`).not.toBeNull();
            if (v !== null && ddRow('Annex A - FPE', path).required === 'Yes') check(v, `${label} is required and must be prefilled`).not.toBe('');
          });
        }
      }

      if (step === 'Vital Signs & Measurements') {
        await test.step('TC-YK2-FPE-SAVE-01 Finalize is blocked while required fields are empty', async () => {
          await fpe.gotoForm(FPE_PIN); // fresh, empty form
          await fpe.step(step);
          const isFinal = (b: string) => /final|submit|fpe|health-screening/i.test(b) && !/draft/i.test(b);
          const before = blocked.filter(isFinal).length;
          const finalize = page.getByRole('button', { name: 'Finalize', exact: true });
          const shown = await finalize.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false);
          check(shown, 'Finalize button is on "Vital Signs & Measurements"').toBe(true);
          if (!shown) return;
          await finalize.click({ timeout: 10_000 });
          await page.waitForTimeout(2500);
          const sent = blocked.filter(isFinal).slice(before);
          check(sent, 'no finalize request may be sent with empty required fields').toEqual([]);
        });
      }
    });
  });

  test('TC-YK2-FPE-SRCH-01 search needs a PIN, case or transaction number', { tag: ['@TC-YK2-FPE-SRCH-01', '@smoke'] }, async () => {
    await fpe.gotoSearch();
    await fpe.searchBox.fill('');
    await fpe.searchBox.blur();
    expect(await fpe.isRequiredMarked('philHealthId')).toBe(true);
    expect((await fpe.searchBox.getAttribute('class')) ?? '').toContain('ng-invalid');
  });

  async function checkControl(f: FpeControl) {
    const name = f.ui;
    if (!(await fpe.isVisible(name))) {
      check(false, `${f.label} (${name}) is on step "${f.step}"`).toBe(true);
      return;
    }

    if (f.kind === 'readonly') {
      check(await fpe.isEditable(name), `${f.label} is carried over and must be read-only`).toBe(false);
      if (f.required === 'Yes' && !f.generated) check(await fpe.value(name), `${f.label} is required and must be prefilled`).not.toBe('');
      return;
    }

    check(await fpe.isEditable(name), `${f.label} is editable${f.showWhen ? ' after its trigger' : ''}`).toBe(true);
    const mustBeRequired = f.required === 'Yes' || (f.required === 'Conditional' && !!f.showWhen);
    if (f.required !== 'Conditional' || f.showWhen) {
      check(await fpe.isRequiredMarked(name), `${f.label}: Data Dictionary Required = ${f.required}${f.showWhen ? ' (after trigger)' : ''}`).toBe(mustBeRequired);
    }

    if (f.kind === 'select' || f.kind === 'radio') {
      const opts = f.kind === 'select' ? await fpe.options(name) : await fpe.radioOptions(name);
      const expected = f.expectOptions ?? f.options;
      if (expected) check(opts.map(norm), `${f.label}: options follow Library Reference "${f.library}"`).toEqual(expected.map(norm));
      else check(opts.length, `${f.label}: has options`).toBeGreaterThan(0);
      check(dupes(opts), `${f.label}: no duplicate options`).toEqual([]);
      if (f.kind === 'select' && f.multi !== undefined) {
        check(await fpe.isMultiSelect(name), `${f.label}: library selection is ${f.multi ? 'Multiple' : 'Single'}`).toBe(f.multi);
      }
      return;
    }

    if (f.kind === 'time') {
      check(await fpe.control(name).getAttribute('type'), `${f.label}: HH:MM time input`).toBe('time');
      return;
    }

    // Text, textarea, number, date
    const original = await fpe.value(name);
    if (mustBeRequired) {
      await fpe.setText(name, '');
      check(await fpe.isInvalid(name), `${f.label}: empty value must be rejected (required)`).toBe(true);
    }
    const fmt = f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : f.format === 'year' ? 'year' : 'text';
    const good = f.sample ?? (fmt === 'text' ? `SDET-${f.ui}`.slice(0, f.size ?? 50) : fmt === 'number' ? '2' : SAMPLE[fmt]);
    await fpe.setText(name, good);
    check(await fpe.isInvalid(name), `${f.label}: valid value "${good}" must be accepted`).toBe(false);

    if (f.size && fmt === 'text') {
      await fpe.setText(name, repeat('A', f.size));
      check((await fpe.value(name)).length, `${f.label}: accepts ${f.size} characters`).toBe(f.size);
      check(await fpe.isInvalid(name), `${f.label}: ${f.size} characters is valid`).toBe(false);
      await fpe.setText(name, repeat('A', f.size + 1));
      const kept = (await fpe.value(name)).length;
      const invalid = await fpe.isInvalid(name);
      check(kept <= f.size || invalid, `${f.label}: ${f.size + 1} characters must be cut to ${f.size} or rejected (kept ${kept}, invalid=${invalid})`).toBe(true);
    }
    for (const bad of INVALID[fmt] ?? []) {
      await fpe.setText(name, bad.value);
      const kept = await fpe.value(name);
      const rejected = (await fpe.isInvalid(name)) || kept !== bad.value;
      check(rejected, `${f.label}: "${bad.value}" (${bad.why}) must be rejected`).toBe(true);
    }
    await fpe.setText(name, original);
  }
});

function describe(f: FpeControl) {
  if (f.kind === 'readonly') return 'read-only';
  return [f.required === 'Yes' ? 'required' : f.required === 'No' ? 'optional' : 'conditional', f.size && f.kind !== 'number' ? `max ${f.size}` : '', f.library ? `lib ${f.library}` : '', f.kind]
    .filter(Boolean).join(', ');
}
