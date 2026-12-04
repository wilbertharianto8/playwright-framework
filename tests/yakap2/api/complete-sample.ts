import { activeCodes, type DdField } from '../spec/dictionary';
import { hasParent, setPath } from './rule-engine';

/**
 * The Postman samples leave out optional groups (specialty forms, guardian, most diagnostic result
 * sub-objects). To test every Data Dictionary field, each missing group is added with a valid value
 * per field, taken from the dictionary itself:
 *   library -> first active code; MM/DD/YYYY -> today; MM/YYYY; HH:MM; YYYY; number -> 1;
 *   required string -> "N" (1-char flag) or "SDET" (cut to size); optional string -> "" (dictionary rule).
 * Groups already in the sample are kept as they are.
 */
export function completeSample<T>(sample: T, rows: DdField[]): T {
  const body = structuredClone(sample) as any;
  const missing = rows.filter((r) => !hasParent(sample, r.jsonPath));
  for (const r of missing) {
    const v = validValue(r);
    if (v !== undefined) setPath(body, r.jsonPath, v);
    else if (!hasParent(body, r.jsonPath)) { setPath(body, r.jsonPath, 0); setPath(body, r.jsonPath, undefined); } // optional number: left out, group kept
  }
  return body;
}

export function validValue(r: DdField): string | number | undefined {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const fmt = `${r.jsonType ?? ''} ${r.format ?? ''}`;
  if (r.library) {
    const c = activeCodes(r.library, r.libraryNote)[0];
    if (c) return r.jsonType === 'number' ? Number(c.code) : c.code;
  }
  if (/MM\/DD\/YYYY/.test(fmt)) return `${mm}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
  if (/MM\/YYYY/.test(fmt)) return `${mm}/${d.getFullYear()}`;
  if (/HH:MM/.test(fmt)) return '09:30';
  if (/^\s*YYYY\s*$/.test(r.format ?? '') || /_year/.test(r.param)) return String(d.getFullYear() - 1);
  if (r.jsonType === 'number') return r.required === 'No' ? undefined : 1;
  if (r.required === 'No') return '';
  if (r.size === 1) return 'N';
  return 'SDET'.slice(0, r.size ?? 4);
}
