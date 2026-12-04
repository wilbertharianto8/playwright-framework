import { test, expect } from '@playwright/test';
import { HAS_PCAPI, PCAPI, PCAPI_SKIP_REASON, PcapiClient } from '../../yakap2/api/pcapi-client';
import { EMPANELMENT_FIELDS, SELECTION_FIELDS, VALIDATOR_FIELDS, VERIFICATION_CODE_FIELDS } from '../../yakap2/api/services.fields';
import { negativeCases, setPath } from '../../yakap2/api/rule-engine';
import { encrypt } from '../../yakap2/api/pcapi-crypto';
import type { FieldSpec } from '../../yakap2/spec/field-spec';

/**
 * Module 1 – Patient Verification & Registration services:
 *   4.2 Primary Care Validator, 4.3 Empanelment, 4.4 Selection, 4.7 Patient Verification Code.
 * Every service gets: common errors (3.4/3.5/3.8) + generated field-rule cases + its business rules.
 * Cases only expect 4xx validation outcomes, so they never create records.
 */
const today = () => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`; };
const tomorrow = () => { const d = new Date(Date.now() + 864e5); return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`; };
const pin = () => PCAPI.testPin || '123456789012';

interface Service { key: string; name: string; path: string; fields: FieldSpec[]; body: () => any }
const SERVICES: Service[] = [
  { key: 'VAL', name: '4.2 Primary Care Validator', path: '/api/v1/philhealth-yakap-validator', fields: VALIDATOR_FIELDS,
    body: () => ({ patient_pin: pin(), eff_year: '', first_name: '', last_name: '', middle_name: '', patient_dob: '', consent: true }) },
  { key: 'EMP', name: '4.3 YAKAP Empanelment', path: '/api/v1/yakap-empanelment', fields: EMPANELMENT_FIELDS,
    body: () => ({ patient_pin: pin(), consent: true, patient_verification_mode: 'OTP', pcu_transaction_code: '', one_time_pin: 'SDET-OTP-0000', valid_id_type: '', valid_id_image: '', created_by: 'SDET-qa.automation' }) },
  { key: 'SEL', name: '4.4 YAKAP Selection', path: '/api/v1/yakap-selection', fields: SELECTION_FIELDS,
    body: () => ({ patient_pin: pin(), selection_date: today(), consent: true, patient_verification_mode: 'OTP', pcu_transaction_code: '', one_time_pin: 'SDET-OTP-0000', valid_id_type: '', valid_id_image: '' }) },
  { key: 'OTP', name: '4.7 Patient Verification Code', path: '/api/v1/yakap-patient-verification-code', fields: VERIFICATION_CODE_FIELDS,
    body: () => ({ patient_pin: pin(), one_time_pin: 'SDET-OTP-0000', transaction_date: today(), consent: true }) },
];

for (const svc of SERVICES) {
  test.describe(`YAKAP 2.0 API - ${svc.name}`, { tag: ['@yakap2', '@yakap2-api', `@yakap2-${svc.key.toLowerCase()}`] }, () => {
    test.skip(!HAS_PCAPI, PCAPI_SKIP_REASON);

    // ---- Common errors for every encrypted endpoint (3.4, 3.5, 3.8) ----
    test(`TC-YK2-${svc.key}-C01 missing bearer token -> 401 unauthorized`, async ({ request }) => {
      const r = await new PcapiClient(request).post(svc.path, svc.body(), { token: null });
      expect(r.http).toBe(401);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'unauthorized' }));
    });
    test(`TC-YK2-${svc.key}-C02 invalid bearer token -> 401 unauthorized`, async ({ request }) => {
      const r = await new PcapiClient(request).post(svc.path, svc.body(), { token: 'eyJhbGciOiJub25lIn0.e30.SDET' });
      expect(r.http).toBe(401);
    });
    test(`TC-YK2-${svc.key}-C03 consent false -> 403 consent_required`, async ({ request }) => {
      const r = await new PcapiClient(request).post(svc.path, { ...svc.body(), consent: false });
      expect(r.http).toBe(403);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'consent_required' }));
    });
    test(`TC-YK2-${svc.key}-C04 consent missing -> 403 consent_required`, async ({ request }) => {
      const b = svc.body(); delete b.consent;
      const r = await new PcapiClient(request).post(svc.path, b);
      expect(r.http).toBe(403);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'consent_required' }));
    });
    test(`TC-YK2-${svc.key}-C05 plain (unencrypted) JSON body -> 400 decryption_failed`, async ({ request }) => {
      const r = await new PcapiClient(request).post(svc.path, null, { raw: svc.body() });
      expect(r.http).toBe(400);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'decryption_failed' }));
    });
    test(`TC-YK2-${svc.key}-C06 encrypted with wrong cipher key -> 400 decryption_failed`, async ({ request }) => {
      const raw = encrypt(JSON.stringify(svc.body()), 'SDET-WRONG-CIPHER-KEY');
      const r = await new PcapiClient(request).post(svc.path, null, { raw });
      expect(r.http).toBe(400);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'decryption_failed' }));
    });
    test(`TC-YK2-${svc.key}-C07 hash does not match -> 400 hash_mismatch`, async ({ request }) => {
      const raw = { ...encrypt(JSON.stringify(svc.body()), PCAPI.cipherKey), hash: 'f'.repeat(64) };
      const r = await new PcapiClient(request).post(svc.path, null, { raw });
      expect(r.http).toBe(400);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'hash_mismatch' }));
    });
    test(`TC-YK2-${svc.key}-C08 error responses are plain JSON in the standard envelope`, async ({ request }) => {
      const r = await new PcapiClient(request).post(svc.path, { ...svc.body(), consent: false });
      expect(r.body).toMatchObject({ status: 'error', code: r.http });
      expect(r.body.request_id).toMatch(/^[0-9a-f-]{36}$/i);
      expect(r.body.data).toBeUndefined();
      expect(r.body.errors?.length).toBeGreaterThan(0);
      for (const e of r.body.errors!) expect(e).toEqual({ field: expect.any(String), issue: expect.stringMatching(/^[a-z_]+$/) });
    });

    // ---- Generated field rules ----
    for (const c of negativeCases(svc.fields, svc.key)) {
      test(`TC-YK2-${c.id} ${c.title}`, { tag: '@yakap2-field-rule' }, async ({ request }) => {
        const body = svc.body();
        c.mutate(body);
        const r = await new PcapiClient(request).post(svc.path, body);
        expect(r.http, JSON.stringify(r.body)).toBe(c.expect.http);
        expect(r.body.errors).toContainEqual(expect.objectContaining({ field: c.expect.field, issue: c.expect.issue }));
      });
    }
  });
}

// ---- Business / conditional rules ----
test.describe('YAKAP 2.0 API - Module 1 business rules', { tag: ['@yakap2', '@yakap2-api'] }, () => {
  test.skip(!HAS_PCAPI, PCAPI_SKIP_REASON);
  const sel = SERVICES.find((s) => s.key === 'SEL')!;
  const val = SERVICES.find((s) => s.key === 'VAL')!;

  test('TC-YK2-BR-01 Selection: selection_date in the future -> 400', async ({ request }) => {
    const r = await new PcapiClient(request).post(sel.path, { ...sel.body(), selection_date: tomorrow() });
    expect(r.http).toBe(400);
    expect(r.body.errors).toContainEqual(expect.objectContaining({ field: 'selection_date', issue: 'validation_error' }));
  });

  for (const [mode, field] of [['PCU', 'pcu_transaction_code'], ['OTP', 'one_time_pin'], ['VALID_ID', 'valid_id_type']] as const) {
    test(`TC-YK2-BR-02-${mode} Selection: mode ${mode} without ${field} -> 400`, async ({ request }) => {
      const b = { ...sel.body(), patient_verification_mode: mode, pcu_transaction_code: '', one_time_pin: '', valid_id_type: '', valid_id_image: '' };
      const r = await new PcapiClient(request).post(sel.path, b);
      expect(r.http).toBe(400);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ field, issue: 'validation_error' }));
    });
  }

  test('TC-YK2-BR-03 Selection: VALID_ID image that is not base-64 JPEG -> 400', async ({ request }) => {
    const b = { ...sel.body(), patient_verification_mode: 'VALID_ID', one_time_pin: '', valid_id_type: '01', valid_id_image: 'not-base64!!' };
    const r = await new PcapiClient(request).post(sel.path, b);
    expect(r.http).toBe(400);
    expect(r.body.errors).toContainEqual(expect.objectContaining({ field: 'valid_id_image' }));
  });

  test('TC-YK2-BR-04 Validator: neither PIN nor name + birth date -> 400', async ({ request }) => {
    const r = await new PcapiClient(request).post(val.path, { ...val.body(), patient_pin: '' });
    expect(r.http).toBe(400);
  });

  test('TC-YK2-BR-05 Validator: name lookup needs first_name, last_name and patient_dob', async ({ request }) => {
    const r = await new PcapiClient(request).post(val.path, { ...val.body(), patient_pin: '', first_name: 'SDET', last_name: 'SDET', patient_dob: '' });
    expect(r.http).toBe(400);
    expect(r.body.errors).toContainEqual(expect.objectContaining({ field: 'patient_dob' }));
  });

  test('TC-YK2-BR-06 Validator: unknown PIN -> 404 beneficiary_not_found', async ({ request }) => {
    const r = await new PcapiClient(request).post(val.path, { ...val.body(), patient_pin: '000000000001' });
    expect(r.http).toBe(404);
    expect(r.body.errors).toContainEqual({ field: 'patient_pin', issue: 'beneficiary_not_found' });
  });

  test('TC-YK2-BR-07 Validator: success response shape (fields omitted, never null)', async ({ request }) => {
    test.skip(!PCAPI.testPin, 'Set PCAPI_TEST_PIN to a staging beneficiary');
    const r = await new PcapiClient(request).post(val.path, val.body());
    expect(r.http).toBe(200);
    const d: any = r.data;
    expect(d).toMatchObject({ patient_pin: PCAPI.testPin, accre_no: PCAPI.accreNo });
    expect(['VERIFIED', 'FAILED', 'UNVERIFIED']).toContain(d.pcu.status);
    expect(['ASSIGNED', 'TRANSFERRED', 'CANCELLED', 'NOT_ASSIGNED']).toContain(d.selection.status);
    for (const k of ['fpe', 'empanelment', 'consultation']) expect(['Y', 'N']).toContain(d[k].status);
    if (d.pcu.status === 'UNVERIFIED') expect(d.pcu).not.toHaveProperty('latest_date');
    if (d.selection.status === 'NOT_ASSIGNED') expect(d.selection).not.toHaveProperty('transaction_no');
    if (d.selection.status !== 'ASSIGNED') expect(d).not.toHaveProperty('patient_lname');
    expect(JSON.stringify(d)).not.toContain('null');
  });

  test('TC-YK2-BR-08 Verification code: wrong code -> 422 code_invalid', async ({ request }) => {
    test.skip(!PCAPI.testPin, 'Set PCAPI_TEST_PIN to a staging beneficiary');
    const otp = SERVICES.find((s) => s.key === 'OTP')!;
    const r = await new PcapiClient(request).post(otp.path, otp.body());
    expect([404, 422]).toContain(r.http);
    expect(r.body.errors?.[0]?.issue).toMatch(/code_invalid|code_not_found/);
  });
});

// Keep setPath referenced for future write-enabled cases.
void setPath;
