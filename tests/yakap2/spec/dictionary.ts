import dictionary from './data/dictionary.json';
import library from './data/library.json';
import type { FieldSpec, Format, Required } from './field-spec';

/**
 * PCAPI YAKAP 2.0 Data Dictionary + Library Reference (rev20261026), converted to JSON by
 * scripts/yakap2-dd-to-json.py. These are the authoritative field rules: the UI and API suites
 * for Module 2 onwards read sizes, required flags, formats and code lists from here.
 *
 * To update after a new revision:
 *   python3 -I scripts/yakap2-dd-to-json.py <Data_Dictionary.xlsx> <Library_Reference.xlsx>
 */
export interface DdField {
  group: string | null; param: string; dbType: string; size: number | null; sizeUnit: string | null;
  description: string | null; required: string | null; constraint: string | null; format: string | null;
  standard: string | null; default: string | null; validValues: string | null; library: string | null;
  libraryNote: string | null; formSection: string | null; formField: string | null; jsonType: string | null; jsonPath: string;
}
export interface LibCode { code: string; desc: string; active: boolean; remarks: string | null }
export interface Library { selection: string | null; codeFormat: string | null; codes: LibCode[] }

export type Annex =
  | 'Annex A - FPE' | 'Annex B - Consultation' | 'Annex C - Diagnostic Request'
  | 'Annex D - Diagnostic Results' | 'Annex E - Medicine' | 'Annex F - Referral Request';

/** Rows whose JSON PATH carries a note ("sexhist.sti_hist (sent once; ...)") repeat another row and are dropped. */
const DD = Object.fromEntries(Object.entries(dictionary as unknown as Record<Annex, DdField[]>)
  .map(([k, rows]) => [k, rows.filter((r) => !/\s/.test(r.jsonPath))])) as Record<Annex, DdField[]>;
const LIB = library as unknown as Record<string, Library>;

export function ddRows(annex: Annex): DdField[] {
  return DD[annex];
}

export function ddRow(annex: Annex, jsonPath: string): DdField {
  const row = DD[annex].find((f) => f.jsonPath === jsonPath);
  if (!row) throw new Error(`${jsonPath} is not in ${annex} of the Data Dictionary`);
  return row;
}

export function lib(name: string): Library {
  const l = LIB[name];
  if (!l) throw new Error(`Library "${name}" is not in the Library Reference`);
  return l;
}

/** Active codes of a library, optionally limited by the dictionary note ("Codes 01 and 02 only"). */
export function activeCodes(name: string, note?: string | null): LibCode[] {
  let codes = lib(name).codes.filter((c) => c.active);
  const only = note?.match(/Codes? ([\d, and]+) only/i);
  if (only) {
    const keep = only[1].split(/,|and/).map((s) => s.trim()).filter(Boolean);
    codes = codes.filter((c) => keep.includes(c.code));
  }
  return codes;
}

function formatOf(f: DdField): Format {
  const fmt = f.format ?? '';
  if (/MM\/DD\/YYYY/.test(fmt)) return 'date';
  if (/^HH:MM/.test(fmt)) return 'time';
  if (/^YYYY$/.test(fmt.trim())) return 'year';
  if (f.standard === 'PSGC') return 'psgc';
  if (/_pin$/.test(f.param) && f.size === 12) return 'pin12';
  if (/email/.test(f.param)) return 'email';
  if (/mobile|landline|contact_no/.test(f.param)) return 'phone';
  if (f.library) return 'code';
  if (f.jsonType === 'number') return 'number';
  return 'text';
}

/** Data Dictionary row as a FieldSpec (shared with the Module 1 rule engine). */
export function toFieldSpec(f: DdField, annex: Annex): FieldSpec {
  const codes = f.library ? activeCodes(f.library, f.libraryNote) : undefined;
  return {
    api: f.jsonPath,
    label: f.formField && f.formField !== '-' ? `${f.formField} (${f.param})` : f.param,
    type: f.jsonType === 'number' ? 'number' : 'string',
    required: (f.required ?? 'No') as Required,
    size: f.dbType === 'CLOB' ? undefined : f.size ?? undefined,
    format: formatOf(f),
    options: codes?.map((c) => c.desc),
    codes: codes?.map((c) => c.code),
    library: f.library ?? undefined,
    multi: f.library ? /multiple/i.test(lib(f.library).selection ?? '') : undefined,
    rule: [f.constraint, f.format].filter(Boolean).join(' | ') || undefined,
    section: `${annex} / ${f.group?.split('\n')[0] ?? ''}`.trim(),
  };
}

export function ddFields(annex: Annex): FieldSpec[] {
  return DD[annex].map((f) => toFieldSpec(f, annex));
}
