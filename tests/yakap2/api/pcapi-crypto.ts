import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** Encrypted data envelope (PCAPI Guide 3.8, Annex C). */
export interface Envelope {
  docMimeType: string;
  hash: string;
  key1: '';
  key2: '';
  iv: string;
  doc: string;
}

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest();

/** AES-256 key = SHA-256 of the facility cipher key (Annex C step 2). */
export function deriveKey(cipherKey: string): Buffer {
  return sha256(Buffer.from(cipherKey, 'utf8'));
}

/** Encrypt per Annex C: SHA-256 hash, null-byte padding, AES-256-CBC with padding off. */
export function encrypt(plain: string | Buffer, cipherKey: string, opts: { iv?: Buffer; mime?: string } = {}): Envelope {
  const data = Buffer.isBuffer(plain) ? plain : Buffer.from(plain, 'utf8');
  const iv = opts.iv ?? randomBytes(16);
  const pad = (16 - (data.length % 16)) % 16;
  const padded = Buffer.concat([data, Buffer.alloc(pad, 0)]);
  const cipher = createCipheriv('aes-256-cbc', deriveKey(cipherKey), iv).setAutoPadding(false);
  const doc = Buffer.concat([cipher.update(padded), cipher.final()]);
  return {
    docMimeType: opts.mime ?? 'application/json',
    hash: sha256(data).toString('hex'),
    key1: '',
    key2: '',
    iv: iv.toString('base64'),
    doc: doc.toString('base64'),
  };
}

/** Decrypt per Annex C and verify the hash. Returns bytes; JSON callers use decryptJson. */
export function decrypt(env: Envelope, cipherKey: string): Buffer {
  const decipher = createDecipheriv('aes-256-cbc', deriveKey(cipherKey), Buffer.from(env.iv, 'base64')).setAutoPadding(false);
  let out = Buffer.concat([decipher.update(Buffer.from(env.doc, 'base64')), decipher.final()]);
  let end = out.length;
  while (end > 0 && out[end - 1] === 0) end--;
  out = out.subarray(0, end);
  const actual = sha256(out).toString('hex');
  if (actual !== env.hash) throw new Error(`hash_mismatch: expected ${env.hash}, got ${actual}`);
  return out;
}

export function decryptJson<T = unknown>(env: Envelope, cipherKey: string): T {
  return JSON.parse(decrypt(env, cipherKey).toString('utf8')) as T;
}
