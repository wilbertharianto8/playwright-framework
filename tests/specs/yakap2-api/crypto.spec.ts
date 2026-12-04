import { test, expect } from '@playwright/test';
import { decrypt, decryptJson, deriveKey, encrypt } from '../../yakap2/api/pcapi-crypto';

/**
 * Annex C – Guidelines for Data Encryption Using the Cipher Key (PCAPI-IG-2.0 p.145-146).
 *   @TC-YK2-CRY-01  AES key derivation matches the test vector
 *   @TC-YK2-CRY-02  Encryption output matches the test vector (hash and doc)
 *   @TC-YK2-CRY-03  Decryption returns the plain JSON and verifies the hash
 *   @TC-YK2-CRY-04  Tampered data is rejected (hash_mismatch)
 *   @TC-YK2-CRY-05  Data already a multiple of 16 bytes gets no padding
 */
const V = {
  cipherKey: 'PCAPI-TEST-CIPHER-KEY-0001',
  aesKeyHex: '8e6d47cdcd376941a5f5e71a76161e2f28f98c4941d31c7791e0255899eb05dd',
  ivB64: 'AAECAwQFBgcICQoLDA0ODw==',
  plain: '{"patient_pin":"123456789012","selection_date":"10/24/2026"}',
  hash: 'c74558f2df0c6d3e26b22853bc46388d712689001f03d6f003b8f73d9f4a17f0',
  doc: '8qipXLTaqv/erRM3acals23bNbNzdX5NeVpUWWYljJdsCUm3x1GfNvTheN/rR5AMpVVSYQmPVNLPcTp78aV84Q==',
};

test.describe('YAKAP 2.0 API - Annex C encryption', { tag: ['@yakap2', '@yakap2-api', '@offline'] }, () => {
  test('TC-YK2-CRY-01 AES key = SHA-256 of cipher key', { tag: '@TC-YK2-CRY-01' }, () => {
    expect(deriveKey(V.cipherKey).toString('hex')).toBe(V.aesKeyHex);
  });

  test('TC-YK2-CRY-02 encryption matches the test vector', { tag: '@TC-YK2-CRY-02' }, () => {
    expect(Buffer.byteLength(V.plain)).toBe(60);
    const env = encrypt(V.plain, V.cipherKey, { iv: Buffer.from(V.ivB64, 'base64') });
    expect(env).toEqual({ docMimeType: 'application/json', hash: V.hash, key1: '', key2: '', iv: V.ivB64, doc: V.doc });
    expect(Buffer.from(env.doc, 'base64').length).toBe(64); // 60 bytes + 4 null bytes
  });

  test('TC-YK2-CRY-03 decryption returns plain JSON and checks the hash', { tag: '@TC-YK2-CRY-03' }, () => {
    const env = { docMimeType: 'application/json', hash: V.hash, key1: '' as const, key2: '' as const, iv: V.ivB64, doc: V.doc };
    expect(decrypt(env, V.cipherKey).toString('utf8')).toBe(V.plain);
    expect(decryptJson(env, V.cipherKey)).toEqual({ patient_pin: '123456789012', selection_date: '10/24/2026' });
  });

  test('TC-YK2-CRY-04 tampered hash is rejected', { tag: '@TC-YK2-CRY-04' }, () => {
    const env = { docMimeType: 'application/json', hash: '0'.repeat(64), key1: '' as const, key2: '' as const, iv: V.ivB64, doc: V.doc };
    expect(() => decrypt(env, V.cipherKey)).toThrow(/hash_mismatch/);
  });

  test('TC-YK2-CRY-05 exact multiple of 16 bytes is not padded', { tag: '@TC-YK2-CRY-05' }, () => {
    const plain = '{"a":"123456789"}'.padEnd(32, ' '); // 32 bytes
    const env = encrypt(plain, V.cipherKey);
    expect(Buffer.from(env.doc, 'base64').length).toBe(32);
    expect(decrypt(env, V.cipherKey).toString('utf8')).toBe(plain);
  });
});
