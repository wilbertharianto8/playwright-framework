import { test, expect } from '@playwright/test';
import { negativeCases, setPath, getPath, hasParent, unusedCode, sameField } from '../../yakap2/api/rule-engine';
import { ddFields } from '../../yakap2/spec/dictionary';
import { ageString } from '../../yakap2/api/fpe-body';
import { SELECTION_FIELDS } from '../../yakap2/api/services.fields';
import { REGISTRATION_FIELDS } from '../../yakap2/spec/registration.fields';

/** Offline self-check of the rule engine, so a broken generator can't hide API gaps. */
test.describe('YAKAP 2.0 API - rule engine self-check', { tag: ['@yakap2', '@offline'] }, () => {
  test('generates the Guide 3.3 cases for a required string', () => {
    const ids = negativeCases(SELECTION_FIELDS, 'SEL').filter((c) => c.field === 'patient_pin').map((c) => c.id.replace('SEL-patient_pin-', ''));
    expect(ids).toEqual(expect.arrayContaining(['null', 'omitted', 'empty', 'oversize', 'wrong-type']));
    expect(ids.some((i) => i.startsWith('format-'))).toBe(true);
  });
  test('optional strings get an "omitted" case (must be sent as "")', () => {
    const c = negativeCases(REGISTRATION_FIELDS, 'FPE').find((x) => x.id === 'FPE-enlistment.occupation-omitted-optional');
    expect(c).toBeDefined();
    const body = { enlistment: { occupation: 'x' } };
    c!.mutate(body);
    expect(body.enlistment).not.toHaveProperty('occupation');
  });
  test('UTF-8 oversize uses 2-byte characters', () => {
    const c = negativeCases(REGISTRATION_FIELDS, 'FPE').find((x) => x.id === 'FPE-enlistment.occupation-oversize-utf8')!;
    const b: any = {}; c.mutate(b);
    expect(Buffer.byteLength(getPath(b, 'enlistment.occupation'))).toBeGreaterThan(100);
    expect(getPath(b, 'enlistment.occupation').length).toBeLessThanOrEqual(100);
  });
  test('setPath creates nested groups and deletes on undefined', () => {
    const b: any = {}; setPath(b, 'a.b', 1); expect(b).toEqual({ a: { b: 1 } }); setPath(b, 'a.b', undefined); expect(b).toEqual({ a: {} });
  });
  test('array paths target the first item and create missing arrays', () => {
    const b: any = { medhist: [{ mdisease_code: '001' }] };
    expect(getPath(b, 'medhist[].mdisease_code')).toBe('001');
    setPath(b, 'medhist[].mhspecific.dialysis_type', 'HD');
    expect(b.medhist[0].mhspecific.dialysis_type).toBe('HD');
    const e: any = {}; setPath(e, 'hosphist[].previous_hospitalization', ''); expect(e).toEqual({ hosphist: [{ previous_hospitalization: '' }] });
    expect(hasParent({ medhist: [{}] }, 'medhist[].mdisease_code')).toBe(true);
    expect(hasParent({}, 'gynehist.menarche_flag')).toBe(false);
  });
  test('unused code keeps the library code shape', () => {
    expect(unusedCode(['001', '002', '999'])).toMatch(/^\d{3}$/);
    expect(['001', '002', '999']).not.toContain(unusedCode(['001', '002', '999']));
    expect(unusedCode(['M', 'F'])).toHaveLength(1);
  });
  test('error field matching accepts dotted, indexed and leaf names', () => {
    expect(sameField('medhist[0].mdisease_code', 'medhist[].mdisease_code')).toBe(true);
    expect(sameField('enlistment.case_no', 'enlistment.case_no')).toBe(true);
    expect(sameField('case_no', 'enlistment.case_no')).toBe(true);
    expect(sameField('patient_pin', 'enlistment.case_no')).toBe(false);
  });
  test('Data Dictionary Annex A loads 143 fields with resolved libraries', () => {
    const f = ddFields('Annex A - FPE');
    expect(f).toHaveLength(143);
    const sex = f.find((x) => x.api === 'enlistment.patient_sex')!;
    expect(sex).toMatchObject({ required: 'Yes', size: 1, format: 'code', codes: ['M', 'F'] });
    expect(f.find((x) => x.api === 'profile.fpe_date')!.format).toBe('date');
    expect(f.find((x) => x.api === 'profile.fpe_time')!.format).toBe('time');
  });
  test('patient_age string follows Y YR(S), M MO(S), D DAY(S)', () => {
    expect(ageString('08/19/1991', '11/04/2026')).toBe('35 YR(S), 2 MO(S), 16 DAY(S)');
    expect(ageString('01/15/2025', '03/20/2026')).toBe('1 YR(S), 2 MO(S), 5 DAY(S)');
  });
});
