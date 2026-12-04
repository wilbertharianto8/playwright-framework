import { test, expect } from '@playwright/test';
import { HAS_PCAPI, PCAPI, PCAPI_SKIP_REASON, PcapiClient } from '../../yakap2/api/pcapi-client';
import { getPath, negativeCases, sameField, setPath } from '../../yakap2/api/rule-engine';
import { ddFields, ddRows } from '../../yakap2/spec/dictionary';
import { conditionalRules, fpeBody, sample } from '../../yakap2/api/fpe-body';

/**
 * Module 2 – Health Screening (FPE) upload, PCAPI-IG-2.0 §4.6.1, field rules from Data Dictionary Annex A (143 fields).
 *   TC-YK2-FPE-C01..C03       auth, consent, envelope
 *   TC-YK2-FPE-<path>-<kind>  generated per field: null / omitted / "" / oversize / UTF-8 bytes / type / format / unknown code
 *   TC-YK2-FPE-COND-<path>    generated from "Required if X = V" rules: trigger set, field missing -> 400
 *   TC-YK2-FPE-BR-01..07      record numbers, computed age and BMI, guardian, sex-specific groups
 *   TC-YK2-FPE-OK-01          valid upload is accepted (only with PCAPI_ALLOW_WRITES=true)
 *
 * The base body is the Postman FPE sample (samples/fpe.json) re-keyed to the PCAPI_ACCRE_NO facility.
 * Every negative case breaks exactly one rule, so the backend must answer 400 and name that field.
 */
const PATH = '/api/v1/yakap-data-upload/fpe';
const FIELDS = ddFields('Annex A - FPE');
const ROWS = ddRows('Annex A - FPE');

function expectFieldError(r: { http: number; body: any }, path: string, issue = 'validation_error') {
  expect(r.http, JSON.stringify(r.body)).toBe(400);
  const hit = (r.body.errors ?? []).some((e: any) => sameField(e.field, path) && e.issue === issue);
  expect(hit, `errors[] names ${path} (${issue}): ${JSON.stringify(r.body.errors)}`).toBe(true);
}

test.describe('YAKAP 2.0 API - Module 2 FPE', { tag: ['@yakap2', '@yakap2-api', '@yakap2-fpe'] }, () => {
  test.skip(!HAS_PCAPI, PCAPI_SKIP_REASON);

  // ---- Common ----
  test('TC-YK2-FPE-C01 missing bearer token -> 401', async ({ request }) => {
    const r = await new PcapiClient(request).post(PATH, fpeBody(), { token: null });
    expect(r.http).toBe(401);
  });
  test('TC-YK2-FPE-C02 consent false -> 403 consent_required', async ({ request }) => {
    const r = await new PcapiClient(request).post(PATH, { ...fpeBody(), consent: false });
    expect(r.http).toBe(403);
    expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'consent_required' }));
  });
  test('TC-YK2-FPE-C03 plain (unencrypted) body -> 400 decryption_failed', async ({ request }) => {
    const r = await new PcapiClient(request).post(PATH, null, { raw: fpeBody() });
    expect(r.http).toBe(400);
    expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'decryption_failed' }));
  });

  // ---- Generated field rules (fields present in the sample body) ----
  for (const c of negativeCases(FIELDS, 'FPE', sample)) {
    test(`TC-YK2-${c.id} ${c.title}`, { tag: '@yakap2-field-rule' }, async ({ request }) => {
      const body = fpeBody();
      c.mutate(body);
      expectFieldError(await new PcapiClient(request).post(PATH, body), c.field, c.expect.issue);
    });
  }

  // ---- Generated conditional rules: "Required if <param> = <value>" ----
  for (const { row, trigger, value } of conditionalRules(ROWS)) {
    test(`TC-YK2-FPE-COND-${row.jsonPath} required when ${trigger.param} = ${value}`, { tag: '@yakap2-cond-rule' }, async ({ request }) => {
      const body = fpeBody();
      setPath(body, trigger.jsonPath, trigger.jsonType === 'number' ? Number(value) : value);
      setPath(body, row.jsonPath, row.jsonType === 'number' ? undefined : '');
      expectFieldError(await new PcapiClient(request).post(PATH, body), row.jsonPath);
    });
  }

  // ---- Business rules ----
  test('TC-YK2-FPE-BR-01 accre_no different from the token facility -> 400', async ({ request }) => {
    const b = fpeBody();
    b.enlistment.accre_no = b.enlistment.accre_no === 'H99999999' ? 'H99999998' : 'H99999999';
    expectFieldError(await new PcapiClient(request).post(PATH, b), 'enlistment.accre_no');
  });
  for (const [path, letter] of [['enlistment.case_no', 'T'], ['enlistment.enlist_transaction_no', 'E'], ['profile.profile_transaction_no', 'P']] as const) {
    test(`TC-YK2-FPE-BR-02 ${path}: wrong prefix / accre segment -> 400`, async ({ request }) => {
      const b = fpeBody();
      const v: string = getPath(b, path);
      setPath(b, path, (letter === 'T' ? 'X' : 'T') + v.slice(1));
      expectFieldError(await new PcapiClient(request).post(PATH, b), path);
      const b2 = fpeBody();
      setPath(b2, path, letter + 'H00000000' + v.slice(10));
      expectFieldError(await new PcapiClient(request).post(PATH, b2), path);
    });
  }
  test('TC-YK2-FPE-BR-03 patient_age that does not match patient_dob and fpe_date -> 400', async ({ request }) => {
    const b = fpeBody();
    b.profile.patient_age = '1 YR(S), 0 MO(S), 0 DAY(S)';
    expectFieldError(await new PcapiClient(request).post(PATH, b), 'profile.patient_age');
  });
  test('TC-YK2-FPE-BR-04 bmi that differs from weight / height² (2 dp) -> 400', async ({ request }) => {
    const b = fpeBody();
    b.pepert.bmi = Number((b.pepert.weight / (b.pepert.height / 100) ** 2 + 1).toFixed(2));
    expectFieldError(await new PcapiClient(request).post(PATH, b), 'pepert.bmi');
  });
  test('TC-YK2-FPE-BR-05 guardian sent for a member (MM) must be left out -> 400', async ({ request }) => {
    const b = fpeBody();
    b.guardian = { guardian_name: 'SDET Guardian', guardian_age: 40, guardian_sex: 'F', guardian_birthday: '01/01/1986', guardian_contact_no: '09171234567', guardian_relationship: '01', guardian_pin: '' };
    const r = await new PcapiClient(request).post(PATH, b);
    expect(r.http, JSON.stringify(r.body)).toBe(400);
    expect((r.body.errors ?? []).some((e: any) => /guardian/.test(e.field))).toBe(true);
  });
  test('TC-YK2-FPE-BR-06 dependent (DD) without guardian -> 400 on guardian fields', async ({ request }) => {
    const b = fpeBody();
    b.enlistment.patient_type = 'DD';
    delete b.guardian;
    const r = await new PcapiClient(request).post(PATH, b);
    expect(r.http, JSON.stringify(r.body)).toBe(400);
    expect((r.body.errors ?? []).some((e: any) => /guardian/.test(e.field))).toBe(true);
  });
  test('TC-YK2-FPE-BR-07 female-only groups (gynehist) sent for a male patient -> 400', async ({ request }) => {
    const b = fpeBody();
    b.enlistment.patient_sex = 'M';
    b.gynehist = { menarche_flag: 'N', gynecological_disease_flag: 'N', gynecological_disease: '', gyn_sexually_transmitted_flag: 'N', gyn_sexually_transmitted_disease: '' };
    const r = await new PcapiClient(request).post(PATH, b);
    expect(r.http, JSON.stringify(r.body)).toBe(400);
    expect((r.body.errors ?? []).some((e: any) => /gynehist|menarche/.test(e.field))).toBe(true);
  });

  // ---- Happy path (creates a record) ----
  test('TC-YK2-FPE-OK-01 valid FPE upload is accepted', async ({ request }) => {
    test.skip(!PCAPI.allowWrites || !PCAPI.testPin, 'Creates a record: set PCAPI_ALLOW_WRITES=true and PCAPI_TEST_PIN');
    const r = await new PcapiClient(request).post(PATH, fpeBody());
    expect([200, 201, 202], JSON.stringify(r.body)).toContain(r.http);
    expect(r.body.status).toBe('success');
  });
});
