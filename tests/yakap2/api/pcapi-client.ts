import { type APIRequestContext, type APIResponse } from '@playwright/test';
import { decryptJson, encrypt, type Envelope } from './pcapi-crypto';

/** PCAPI connection settings (shared/env/staging.env). Live tests skip when these are missing. */
export const PCAPI = {
  baseUrl: (process.env.PCAPI_BASE_URL || '').replace(/\/$/, ''), // e.g. https://{pcapi-host}/primary-care
  softwareCertId: process.env.PCAPI_SOFTWARE_CERT_ID || '',
  accreNo: process.env.PCAPI_ACCRE_NO || '',
  secretKey: process.env.PCAPI_SECRET_KEY || '',
  cipherKey: process.env.PCAPI_CIPHER_KEY || '',
  /** A beneficiary PIN usable in staging. */
  testPin: process.env.PCAPI_TEST_PIN || '',
  /** Tests that create records (201) run only when this is "true". */
  allowWrites: process.env.PCAPI_ALLOW_WRITES === 'true',
};
export const HAS_PCAPI = !!(PCAPI.baseUrl && PCAPI.softwareCertId && PCAPI.accreNo && PCAPI.secretKey && PCAPI.cipherKey);
export const PCAPI_SKIP_REASON = 'Set PCAPI_BASE_URL, PCAPI_SOFTWARE_CERT_ID, PCAPI_ACCRE_NO, PCAPI_SECRET_KEY, PCAPI_CIPHER_KEY in shared/env/staging.env';

export interface PcapiResult<T = any> {
  http: number;
  body: { status: string; code: number; message: string; timestamp: string; request_id: string; data?: any; errors?: { field: string; issue: string }[] };
  /** Decrypted data (success responses only). */
  data?: T;
}

export class PcapiClient {
  private token = '';
  private tokenAt = 0;

  constructor(private readonly request: APIRequestContext) {}

  /** POST /api/v1/auth/token (plain JSON, Guide 3.2). */
  async getToken(body: Record<string, unknown> = { software_cert_id: PCAPI.softwareCertId, accre_no: PCAPI.accreNo, secret_key: PCAPI.secretKey }) {
    const res = await this.request.post(`${PCAPI.baseUrl}/api/v1/auth/token`, { data: body });
    return this.read(res, false);
  }

  async bearer() {
    // Tokens last 3600 s; refresh a little early.
    if (!this.token || Date.now() - this.tokenAt > 55 * 60_000) {
      const r = await this.getToken();
      if (r.http !== 200) throw new Error(`token request failed: ${r.http} ${JSON.stringify(r.body)}`);
      this.token = r.body.data.access_token;
      this.tokenAt = Date.now();
    }
    return this.token;
  }

  /** Encrypted POST (Guide 3.8). `raw` sends the body as-is (to test decryption errors). */
  async post<T = any>(path: string, plain: unknown, opts: { raw?: unknown; token?: string | null } = {}): Promise<PcapiResult<T>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    const token = opts.token === undefined ? await this.bearer() : opts.token;
    if (token) headers.Authorization = `Bearer ${token}`;
    const data = opts.raw !== undefined ? opts.raw : encrypt(JSON.stringify(plain), PCAPI.cipherKey);
    return this.read<T>(await this.request.post(`${PCAPI.baseUrl}${path}`, { headers, data }), true);
  }

  async get<T = any>(path: string): Promise<PcapiResult<T>> {
    const res = await this.request.get(`${PCAPI.baseUrl}${path}`, { headers: { Authorization: `Bearer ${await this.bearer()}`, Accept: 'application/json' } });
    return this.read<T>(res, true);
  }

  private async read<T>(res: APIResponse, encrypted: boolean): Promise<PcapiResult<T>> {
    const body = await res.json().catch(async () => ({ raw: await res.text() }));
    const out: PcapiResult<T> = { http: res.status(), body };
    if (encrypted && body?.data?.doc && body.data.docMimeType === 'application/json') out.data = decryptJson<T>(body.data as Envelope, PCAPI.cipherKey);
    return out;
  }
}
