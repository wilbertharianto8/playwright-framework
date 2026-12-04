import type { FieldSpec, Format } from '../spec/field-spec';
import { INVALID } from '../spec/field-spec';

/**
 * Turns FieldSpec rules into negative API cases, following Guide 3.3 (values, empty strings,
 * null and omitted fields) and 3.4 (400 validation_error lists every failing field).
 */
export interface NegativeCase {
  id: string;
  title: string;
  field: string;
  mutate: (body: any) => void;
  expect: { http: number; issue: string; field?: string };
}

/** "medhist[].mdisease_code" -> ["medhist", 0, "mdisease_code"] (array paths target the first item). */
function keysOf(path: string): (string | number)[] {
  return path.split('.').flatMap((k) => (k.endsWith('[]') ? [k.slice(0, -2), 0] : [k]));
}
export function getPath(obj: any, path: string) {
  return keysOf(path).reduce((o: any, k) => (o == null ? o : o[k]), obj);
}
export function setPath(obj: any, path: string, value: unknown) {
  const keys = keysOf(path);
  const last = keys.pop()!;
  const target = keys.reduce((o: any, k, i) => (o[k] ??= typeof keys[i + 1] === 'number' ? [] : {}), obj);
  if (value === undefined) delete target[last];
  else target[last] = value;
}
/** True when the object or array that holds the field exists in the body. */
export function hasParent(obj: any, path: string) {
  const keys = keysOf(path);
  keys.pop();
  return keys.length === 0 || getPath(obj, path.slice(0, path.lastIndexOf('.'))) != null;
}
/** Error "field" values may use dots, [0] indexes or just the leaf name. */
export function sameField(errField: string | undefined, path: string) {
  if (!errField) return false;
  const norm = (s: string) => s.replace(/\[\d*\]/g, '');
  const a = norm(errField), b = norm(path);
  return a === b || b.endsWith('.' + a) || a.endsWith('.' + b.split('.').pop());
}

/**
 * @param sample when given, fields whose parent object/array is not in the sample are skipped
 *               (they need a conditional setup and are covered by business-rule tests).
 */
export function negativeCases(fields: FieldSpec[], prefix: string, sample?: any): NegativeCase[] {
  const cases: NegativeCase[] = [];
  if (sample) fields = fields.filter((f) => hasParent(sample, f.api));
  const add = (f: FieldSpec, kind: string, title: string, mutate: (b: any) => void, issue = 'validation_error', http = 400) =>
    cases.push({ id: `${prefix}-${f.api}-${kind}`, title: `${f.api}: ${title}`, field: f.api, mutate, expect: { http, issue, field: f.api } });

  for (const f of fields) {
    if (f.api === 'consent') continue;
    // null is never accepted (3.3).
    add(f, 'null', 'null is rejected', (b) => setPath(b, f.api, null));

    if (f.required === 'Yes') {
      add(f, 'omitted', 'required field omitted', (b) => setPath(b, f.api, undefined));
      if (f.type === 'string') add(f, 'empty', 'required string sent as ""', (b) => setPath(b, f.api, ''));
    }
    // Optional strings must be present as "" – omitting them is rejected (3.3).
    if (f.required === 'No' && f.type === 'string') add(f, 'omitted-optional', 'optional string omitted (must be "")', (b) => setPath(b, f.api, undefined));

    if (f.type === 'string' && f.size) add(f, 'oversize', `longer than ${f.size} bytes`, (b) => setPath(b, f.api, 'X'.repeat(f.size! + 1)));
    // UTF-8 byte size: ñ counts as two bytes (Validation rules table).
    if (f.type === 'string' && f.size && f.size >= 2 && (!f.format || f.format === 'text'))
      add(f, 'oversize-utf8', `${Math.ceil((f.size + 1) / 2)}×"ñ" exceeds ${f.size} bytes`, (b) => setPath(b, f.api, 'ñ'.repeat(Math.ceil((f.size! + 1) / 2))));

    if (f.type === 'string') add(f, 'wrong-type', 'number instead of string', (b) => setPath(b, f.api, 12345));
    if (f.type === 'number') add(f, 'wrong-type', 'string instead of number', (b) => setPath(b, f.api, '12'));

    for (const bad of INVALID[f.format as Format] ?? []) add(f, `format-${bad.why.replace(/\W+/g, '-')}`, `invalid format (${bad.why})`, (b) => setPath(b, f.api, bad.value));
    if (f.format === 'code' && (f.options || f.codes)) {
      const bad = f.codes?.length ? unusedCode(f.codes) : 'ZZ';
      add(f, 'unknown-code', `code "${bad}" not in Library Reference${f.library ? ` (${f.library})` : ''}`, (b) => setPath(b, f.api, bad));
    }
  }
  return cases;
}

/** A value shaped like the library codes (same length, digits or letters) but not one of them. */
export function unusedCode(codes: string[]) {
  const len = codes[0].length;
  const digits = codes.every((c) => /^\d+$/.test(c));
  const pool = digits ? Array.from({ length: 10 ** Math.min(len, 3) }, (_, i) => String(i).padStart(len, '0')) : ['Z', 'X', 'Q', 'ZZ', 'XX', 'ZZZ'].filter((c) => c.length === len);
  return pool.reverse().find((c) => !codes.includes(c)) ?? 'ZZ';
}
