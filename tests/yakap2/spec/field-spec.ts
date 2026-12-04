/**
 * Field rules taken from the PCAPI YAKAP 2.0 Implementation Guide (PCAPI-IG-2.0, Rev.20261026).
 * The Data Dictionary rev20261026 prevails where it differs; swap values here when it is shared.
 *
 * One FieldSpec describes a field once; the UI suites (tests/yakap2) and the API suites
 * (tests/api/yakap2) both generate their checks from it.
 */
export type Required = 'Yes' | 'No' | 'Conditional';
export type Format = 'text' | 'digits' | 'pin12' | 'email' | 'phone' | 'psgc' | 'date' | 'time' | 'year' | 'number' | 'code';

export interface FieldSpec {
  /** API JSON path, e.g. "enlistment.patient_mobile_no". */
  api: string;
  /** Angular formcontrolname on the Embrace screen; omit when the field is not on the screen. */
  ui?: string;
  /** Label shown on the screen (for messages only). */
  label: string;
  type: 'string' | 'number' | 'boolean';
  required: Required;
  /** Spec size in bytes (string(n)). */
  size?: number;
  format?: Format;
  /** Allowed values. For coded UI dropdowns these are the visible option texts. */
  options?: string[];
  /** Library codes sent in the API (same order as options). */
  codes?: string[];
  /** Library Reference name the codes come from. */
  library?: string;
  /** Library allows several codes in one value. */
  multi?: boolean;
  /** Field is filled from the PhilHealth masterlist and must not be editable on screen. */
  readOnly?: boolean;
  /** Rule text from the guide, quoted in test titles and failure messages. */
  rule?: string;
  /** Guide section. */
  section: string;
}

/** Valid sample values per format (used to fill the "happy" value before mutating one field). */
export const SAMPLE: Record<Format, string> = {
  text: 'SDET Sample',
  digits: '1234567890',
  pin12: '123456789012',
  email: 'sdet-sample@example.test',
  phone: '09171234567',
  psgc: '0402100000',
  date: '10/23/2026',
  time: '09:30',
  year: '2026',
  number: '1',
  code: '01',
};

/** Values that must be rejected for each format. */
export const INVALID: Partial<Record<Format, { value: string; why: string }[]>> = {
  pin12: [
    { value: '12345', why: 'fewer than 12 digits' },
    { value: 'abcdefghijkl', why: 'letters' },
    { value: '1234-5678-90', why: 'separators' },
  ],
  email: [
    { value: 'not-an-email', why: 'no @' },
    { value: 'sdet@', why: 'no domain' },
  ],
  phone: [
    { value: 'ABCDEFGHIJK', why: 'letters' },
    { value: '0917-123-45#', why: 'symbols' },
  ],
  psgc: [
    { value: 'Manila', why: 'name instead of PSGC code' },
    { value: '04021', why: 'fewer than 10 digits' },
  ],
  digits: [{ value: 'abc', why: 'letters' }],
  number: [{ value: 'abc', why: 'letters' }],
  date: [
    { value: '2026-10-23', why: 'not MM/DD/YYYY' },
    { value: '13/45/2026', why: 'impossible date' },
  ],
  time: [
    { value: '9:30 AM', why: 'not HH:MM' },
    { value: '25:61', why: 'impossible time' },
  ],
  year: [
    { value: '26', why: 'not YYYY' },
    { value: 'abcd', why: 'letters' },
  ],
};

export function repeat(char: string, n: number) {
  return char.repeat(Math.max(0, n));
}
