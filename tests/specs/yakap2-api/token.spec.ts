import { test, expect } from '@playwright/test';
import { HAS_PCAPI, PCAPI, PCAPI_SKIP_REASON, PcapiClient } from '../../yakap2/api/pcapi-client';
import { TOKEN_FIELDS } from '../../yakap2/api/services.fields';
import { negativeCases } from '../../yakap2/api/rule-engine';

/**
 * Guide 3.2 – POST /api/v1/auth/token (plain JSON, no encryption).
 *   @TC-YK2-TOK-01  Valid credentials return a Bearer token valid for 3600 s
 *   @TC-YK2-TOK-02  Wrong secret_key -> 401 invalid_credentials
 *   @TC-YK2-TOK-03  accre_no not 9 characters -> 400 validation_error
 *   @TC-YK2-TOK-04  Unknown software_cert_id -> 401 invalid_credentials
 *   @TC-YK2-TOK-05..  Field rules (missing / empty / null / wrong type) -> 400 validation_error
 */
test.describe('YAKAP 2.0 API - Token', { tag: ['@yakap2', '@yakap2-api', '@yakap2-token'] }, () => {
  test.skip(!HAS_PCAPI, PCAPI_SKIP_REASON);
  const valid = () => ({ software_cert_id: PCAPI.softwareCertId, accre_no: PCAPI.accreNo, secret_key: PCAPI.secretKey });

  test('TC-YK2-TOK-01 valid credentials return a Bearer token', { tag: '@TC-YK2-TOK-01' }, async ({ request }) => {
    const r = await new PcapiClient(request).getToken(valid());
    expect(r.http).toBe(200);
    expect(r.body).toMatchObject({ status: 'success', code: 200 });
    expect(r.body.request_id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(r.body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
    expect(r.body.data).toMatchObject({ token_type: 'Bearer', expires_in: 3600 });
    expect(r.body.data.access_token).toEqual(expect.any(String));
    // Token payload (reference only): sub = software_cert_id, accre_no, exp - iat = 3600.
    const payload = JSON.parse(Buffer.from(r.body.data.access_token.split('.')[1], 'base64url').toString());
    expect(payload).toMatchObject({ sub: PCAPI.softwareCertId, accre_no: PCAPI.accreNo });
    expect(payload.exp - payload.iat).toBe(3600);
  });

  test('TC-YK2-TOK-02 wrong secret_key is rejected', { tag: '@TC-YK2-TOK-02' }, async ({ request }) => {
    const r = await new PcapiClient(request).getToken({ ...valid(), secret_key: 'SDET-wrong-secret' });
    expect(r.http).toBe(401);
    expect(r.body.errors).toContainEqual({ field: 'secret_key', issue: 'invalid_credentials' });
  });

  test('TC-YK2-TOK-03 accre_no must be exactly 9 characters', { tag: '@TC-YK2-TOK-03' }, async ({ request }) => {
    for (const accre of ['H1234567', 'H123456789']) {
      const r = await new PcapiClient(request).getToken({ ...valid(), accre_no: accre });
      expect(r.http, `accre_no=${accre}`).toBe(400);
      expect(r.body.errors).toContainEqual(expect.objectContaining({ field: 'accre_no', issue: 'validation_error' }));
    }
  });

  test('TC-YK2-TOK-04 unknown software_cert_id is rejected', { tag: '@TC-YK2-TOK-04' }, async ({ request }) => {
    const r = await new PcapiClient(request).getToken({ ...valid(), software_cert_id: 'SC-SDET-000000' });
    expect(r.http).toBe(401);
    expect(r.body.errors).toContainEqual(expect.objectContaining({ issue: 'invalid_credentials' }));
  });

  for (const c of negativeCases(TOKEN_FIELDS, 'TOK').filter((c) => !/oversize-utf8|omitted-optional/.test(c.id))) {
    test(`TC-YK2-${c.id} ${c.title}`, { tag: '@yakap2-field-rule' }, async ({ request }) => {
      const body: any = valid();
      c.mutate(body);
      const r = await new PcapiClient(request).getToken(body);
      expect(r.http).toBe(c.expect.http);
      expect(r.body.status).toBe('error');
      expect(r.body.errors).toContainEqual(expect.objectContaining({ field: c.expect.field, issue: c.expect.issue }));
    });
  }
});
