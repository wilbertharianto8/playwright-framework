import { test, expect } from '@playwright/test';
import { HAS_PCAPI, PCAPI, PCAPI_SKIP_REASON, PcapiClient } from './pcapi-client';
import { getPath, hasParent, negativeCases, sameField, setPath } from './rule-engine';
import { ddFields, ddRows, type Annex } from '../spec/dictionary';
import { conditionalRules } from './fpe-body';
import { completeSample } from './complete-sample';

/**
 * Generic PCAPI upload suite, driven only by the Data Dictionary annex and the Postman sample body.
 *   TC-YK2-<P>-C01..C03       auth, consent, envelope
 *   TC-YK2-<P>-<path>-<kind>  per field: null / omitted / "" / oversize / UTF-8 bytes / type / format / unknown code
 *   TC-YK2-<P>-COND-<path>    "Required if X = V": trigger set, field missing -> 400
 *   TC-YK2-<P>-BR-NO-<path>   record numbers: wrong prefix letter / other facility -> 400
 *   TC-YK2-<P>-OK-01          valid upload accepted (only with PCAPI_ALLOW_WRITES=true)
 * Every negative case breaks exactly one rule, so the backend must answer 400 and name that field.
 */
const RECORD_NO = /^([A-Z])([A-Z]\d{8})(\d{8})(\d{5})$/;

/** Sample body re-keyed to the configured facility: the accre segment of every record number is replaced. */
export function rekey(sample: any): any {
  const accre = PCAPI.accreNo;
  const walk = (o: any): any => {
    if (Array.isArray(o)) return o.map(walk);
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v)]));
    if (typeof o === 'string' && accre) { const m = o.match(RECORD_NO); if (m) return m[1] + accre + m[3] + m[4]; }
    return o;
  };
  const b = walk(structuredClone(sample));
  if (PCAPI.testPin) for (const p of ['soap.patient_pin', 'enlistment.patient_pin']) if (getPath(b, p) !== undefined) setPath(b, p, PCAPI.testPin);
  return b;
}

/** Paths (array paths as a[]) of record-number values in the sample. */
function recordNumberPaths(o: any, p = ''): string[] {
  if (Array.isArray(o)) return o.length ? recordNumberPaths(o[0], `${p}[]`) : [];
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => recordNumberPaths(v, p ? `${p}.${k}` : k));
  return typeof o === 'string' && RECORD_NO.test(o) ? [p] : [];
}

export function expectFieldError(r: { http: number; body: any }, path: string, issue = 'validation_error') {
  expect(r.http, JSON.stringify(r.body)).toBe(400);
  const hit = (r.body.errors ?? []).some((e: any) => sameField(e.field, path) && e.issue === issue);
  expect(hit, `errors[] names ${path} (${issue}): ${JSON.stringify(r.body.errors)}`).toBe(true);
}

export function defineUploadSuite(o: { title: string; prefix: string; tag: string; annex: Annex; path: string; sample: any }) {
  const FIELDS = ddFields(o.annex);
  const ROWS = ddRows(o.annex);
  const sample = completeSample(o.sample, ROWS); // every dictionary group present
  const body = () => rekey(sample);

  test.describe(`YAKAP 2.0 API - ${o.title}`, { tag: ['@yakap2', '@yakap2-api', o.tag] }, () => {
    test.skip(!HAS_PCAPI, PCAPI_SKIP_REASON);

    test(`TC-YK2-${o.prefix}-C01 missing bearer token -> 401`, async ({ request }) => {
      expect((await new PcapiClient(request).post(o.path, body(), { token: null })).http).toBe(401);
    });
    test(`TC-YK2-${o.prefix}-C02 consent false -> 403 consent_required`, async ({ request }) => {
      const r = await new PcapiClient(request).post(o.path, { ...body(), consent: false });
      expect(r.http).toBe(403);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'consent_required' }));
    });
    test(`TC-YK2-${o.prefix}-C03 plain (unencrypted) body -> 400 decryption_failed`, async ({ request }) => {
      const r = await new PcapiClient(request).post(o.path, null, { raw: body() });
      expect(r.http).toBe(400);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'decryption_failed' }));
    });

    for (const c of negativeCases(FIELDS, o.prefix, sample)) {
      test(`TC-YK2-${c.id} ${c.title}`, { tag: '@yakap2-field-rule' }, async ({ request }) => {
        const b = body();
        c.mutate(b);
        expectFieldError(await new PcapiClient(request).post(o.path, b), c.field, c.expect.issue);
      });
    }

    for (const { row, trigger, value } of conditionalRules(ROWS)) {
      if (!hasParent(sample, row.jsonPath) || !hasParent(sample, trigger.jsonPath)) continue; // group not in this sample
      test(`TC-YK2-${o.prefix}-COND-${row.jsonPath} required when ${trigger.param} = ${value}`, { tag: '@yakap2-cond-rule' }, async ({ request }) => {
        const b = body();
        setPath(b, trigger.jsonPath, trigger.jsonType === 'number' ? Number(value) : value);
        setPath(b, row.jsonPath, row.jsonType === 'number' ? undefined : '');
        expectFieldError(await new PcapiClient(request).post(o.path, b), row.jsonPath);
      });
    }

    for (const p of recordNumberPaths(sample)) {
      test(`TC-YK2-${o.prefix}-BR-NO-${p} wrong prefix letter or other facility -> 400`, async ({ request }) => {
        const b = body();
        const v: string = getPath(b, p);
        setPath(b, p, (v[0] === 'X' ? 'Y' : 'X') + v.slice(1));
        expectFieldError(await new PcapiClient(request).post(o.path, b), p);
        const b2 = body();
        setPath(b2, p, v[0] + 'H00000000' + v.slice(10));
        expectFieldError(await new PcapiClient(request).post(o.path, b2), p);
      });
    }

    test(`TC-YK2-${o.prefix}-OK-01 valid ${o.title} upload is accepted`, async ({ request }) => {
      test.skip(!PCAPI.allowWrites || !PCAPI.testPin, 'Creates a record: set PCAPI_ALLOW_WRITES=true and PCAPI_TEST_PIN');
      const r = await new PcapiClient(request).post(o.path, body());
      expect([200, 201, 202], JSON.stringify(r.body)).toContain(r.http);
      expect(r.body.status).toBe('success');
    });
  });
}
