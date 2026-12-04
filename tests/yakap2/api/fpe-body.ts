import { PCAPI } from './pcapi-client';
import { ddRows, type DdField } from '../spec/dictionary';
import { completeSample } from './complete-sample';
import fpeSample from './samples/fpe.json';

/** Postman FPE sample (Guide 4.6.1) plus every dictionary group it leaves out. */
export const sample = completeSample(fpeSample, ddRows('Annex A - FPE'));

const mmddyyyy = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
const stamp = (d = new Date()) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

/** Fresh valid body for the configured facility; record numbers use today's date and a random series. */
export function fpeBody(): any {
  const b = structuredClone(sample) as any;
  const accre = PCAPI.accreNo || b.enlistment.accre_no;
  const series = String(Math.floor(Math.random() * 90000) + 10000);
  b.enlistment.accre_no = accre;
  b.enlistment.case_no = `T${accre}${stamp()}${series}`;
  b.enlistment.enlist_transaction_no = `E${accre}${stamp()}${series}`;
  b.profile.profile_transaction_no = `P${accre}${stamp()}${series}`;
  b.profile.fpe_date = mmddyyyy(new Date());
  b.profile.patient_age = ageString(b.enlistment.patient_dob, b.profile.fpe_date);
  if (PCAPI.testPin) b.enlistment.patient_pin = PCAPI.testPin;
  return b;
}

/** "Y YR(S), M MO(S), D DAY(S)" between two MM/DD/YYYY dates (Annex A patient_age format). */
export function ageString(dob: string, on: string) {
  const [bm, bd, by] = dob.split('/').map(Number);
  const [m, d, y] = on.split('/').map(Number);
  let yrs = y - by, mos = m - bm, days = d - bd;
  if (days < 0) { mos -= 1; days += new Date(y, m - 1, 0).getDate(); }
  if (mos < 0) { yrs -= 1; mos += 12; }
  return `${yrs} YR(S), ${mos} MO(S), ${days} DAY(S)`;
}

/** Rows whose constraint reads "Required if <param> = <value>", with the trigger row resolved. */
export function conditionalRules(rows: DdField[]) {
  const out: { row: DdField; trigger: DdField; value: string }[] = [];
  for (const row of rows) {
    const m = row.required === 'Conditional' && row.constraint?.match(/^Required if (\w+) = (\w+)/);
    if (!m) continue;
    const trigger = rows.find((r) => r.param === m[1] && r.jsonPath.split('.')[0] === row.jsonPath.split('.')[0]) ?? rows.find((r) => r.param === m[1]);
    if (trigger && trigger !== row) out.push({ row, trigger, value: m[2] });
  }
  return out;
}
