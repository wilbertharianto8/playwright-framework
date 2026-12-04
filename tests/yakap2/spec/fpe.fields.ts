import { ddRow, toFieldSpec, activeCodes } from './dictionary';
import type { FieldSpec } from './field-spec';

/**
 * Health Screening & Assessment (FPE) screen -> Data Dictionary Annex A.
 * Only the screen mapping lives here; size, required flag, format and code list come from the dictionary.
 */
export type Step = 'Patient Profile' | 'Medical & Surgical History' | 'Family Medical History' | 'Personal & Social History' | 'OB-GYN History' | 'Vital Signs & Measurements';
/** A choice on the screen: mat-select option text, mat-radio-button text, or a plain radio input value. */
export interface Trigger { ui: string; kind: 'select' | 'radio' | 'radioValue' | 'checkbox'; option: RegExp | string }
export type Kind = 'select' | 'radio' | 'text' | 'textarea' | 'date' | 'time' | 'number' | 'readonly';

export interface FpeControl extends FieldSpec {
  ui: string;
  step: Step;
  kind: Kind;
  /** Screen shows the field only after this choice (conditional fields). */
  /** Trigger(s) to apply in order before the field is available. */
  showWhen?: Trigger | Trigger[];
  /** Valid value used for the "accepted" check (e.g. a realistic vital sign). */
  sample?: string;
  /** Filled by the system later (e.g. on Finalize), so it may be empty on a new form. */
  generated?: boolean;
  /** UI option list differs from the library on purpose (for example a fixed subset); compare to this. */
  expectOptions?: string[];
  /** Not shown for the default test patient (female adult member); recorded as not applicable with this reason. */
  notApplicable?: string;
}

const A = 'Annex A - FPE' as const;
const c = (ui: string, step: Step, kind: Kind, path: string, extra: Partial<FpeControl> = {}): FpeControl => ({
  ...toFieldSpec(ddRow(A, path), A), ui, step, kind, ...extra,
});

const COPAY: Trigger = { ui: 'coPaymentFlag', kind: 'select', option: /^With co-payment/ };
const MENSES: Trigger = { ui: 'menstrualApplicable', kind: 'radioValue', option: 'applicable' };
const PREG: Trigger = { ui: 'pregnancyApplicable', kind: 'radioValue', option: 'applicable' };

const P: Step = 'Patient Profile', M: Step = 'Medical & Surgical History', F: Step = 'Family Medical History';
const S: Step = 'Personal & Social History', O: Step = 'OB-GYN History', V: Step = 'Vital Signs & Measurements';

export const FPE_CONTROLS: FpeControl[] = [
  // 1. Patient Profile - FPE details (editable)
  c('fpeClassification', P, 'select', 'profile.fpe_classification_type'),
  c('assessmentDate', P, 'date', 'profile.fpe_date'),
  c('fpeTime', P, 'time', 'profile.fpe_time'),
  c('coPaymentFlag', P, 'select', 'profile.co_payment_flag'),
  c('coPaymentDate', P, 'date', 'profile.co_payment_date_payment', { showWhen: COPAY }),
  c('coPaymentAmount', P, 'number', 'profile.co_payment', { showWhen: COPAY }),
  c('coPaymentBalance', P, 'number', 'profile.co_payment_balance', { showWhen: COPAY }),
  // 1. Patient Profile - carried over from Registration (read-only, required ones prefilled)
  c('facilityName', P, 'readonly', 'enlistment.accre_no'),
  c('caseNumber', P, 'readonly', 'enlistment.case_no'),
  c('enlistTransactionNo', P, 'readonly', 'enlistment.enlist_transaction_no'),
  c('profileTransactionNo', P, 'readonly', 'profile.profile_transaction_no', { generated: true }),
  c('createdBy', P, 'readonly', 'enlistment.created_by', { generated: true }),
  c('assignmentStatus', P, 'readonly', 'enlistment.assignment_status'),
  c('enlistmentDate', P, 'readonly', 'enlistment.assignment_date'),
  c('methodOfServiceDelivery', P, 'readonly', 'profile.method_of_service_delivery'),
  c('patientVerificationMode', P, 'readonly', 'profile.patient_verification_mode'),
  c('mcaFlag', P, 'readonly', 'profile.mca_flag'),
  c('philHealthId', P, 'readonly', 'enlistment.patient_pin'),
  c('lastName', P, 'readonly', 'enlistment.patient_lname'),
  c('firstName', P, 'readonly', 'enlistment.patient_fname'),
  c('middleName', P, 'readonly', 'enlistment.patient_mname'),
  c('extensionName', P, 'readonly', 'enlistment.patient_extname'),
  c('sex', P, 'readonly', 'enlistment.patient_sex'),
  c('dateOfBirth', P, 'readonly', 'enlistment.patient_dob'),
  c('permanentProvince', P, 'readonly', 'enlistment.permanent_address_province_code'),
  c('permanentMunicipality', P, 'readonly', 'enlistment.permanent_address_municipality_code'),
  c('permanentBarangay', P, 'readonly', 'enlistment.permanent_address_barangay_code'),
  c('currentProvince', P, 'readonly', 'enlistment.current_address_province_code'),
  c('currentMunicipality', P, 'readonly', 'enlistment.current_address_municipality_code'),
  c('currentBarangay', P, 'readonly', 'enlistment.current_address_barangay_code'),
  c('mobileNumber', P, 'readonly', 'enlistment.patient_mobile_no'),
  c('emailAddress', P, 'readonly', 'enlistment.email_address'),
  c('alternateMobileNumber', P, 'readonly', 'enlistment.patient_alt_mobile_no'),
  c('landlineNumber', P, 'readonly', 'enlistment.patient_landline_no'),
  c('permanentOtherDetails', P, 'readonly', 'enlistment.permanent_address_other_details'),
  c('currentOtherDetails', P, 'readonly', 'enlistment.current_address_other_details'),
  c('occupation', P, 'readonly', 'enlistment.occupation'),
  c('pwdIdNo', P, 'readonly', 'enlistment.pwd_id_no'),
  c('pcuTransactionCode', P, 'readonly', 'profile.pcu_transaction_code'),
  c('oneTimePin', P, 'readonly', 'profile.one_time_pin'),
  c('validIdType', P, 'readonly', 'profile.valid_id_type'),
  // Guardian: carried over, required only for a dependent (DD); the default patient is a member (MM).
  c('guardianName', P, 'readonly', 'guardian.guardian_name'),
  c('guardianAge', P, 'readonly', 'guardian.guardian_age'),
  c('guardianSex', P, 'readonly', 'guardian.guardian_sex'),
  c('guardianBirthday', P, 'readonly', 'guardian.guardian_birthday'),
  c('guardianContact', P, 'readonly', 'guardian.guardian_contact_no'),
  c('guardianRelationship', P, 'readonly', 'guardian.guardian_relationship'),
  c('guardianPin', P, 'readonly', 'guardian.guardian_pin'),

  // 2. Medical & Surgical History
  c('othersSpecify', M, 'textarea', 'medhist[].mhspecific.specific_desc', { showWhen: { ui: 'medhist', kind: 'checkbox', option: /^Others$/ } }),
  c('isOnDialysis', M, 'select', 'medhist[].mhspecific.is_on_dialysis'),
  c('dialysisType', M, 'text', 'medhist[].mhspecific.dialysis_type', { showWhen: { ui: 'isOnDialysis', kind: 'select', option: /^Yes$/ } }),
  c('dialysisYearStarted', M, 'text', 'medhist[].mhspecific.dialysis_year_started', { showWhen: { ui: 'isOnDialysis', kind: 'select', option: /^Yes$/ }, format: 'year' }),
  c('draftOperation', M, 'text', 'surghist[].surg_desc'),
  c('draftOperationDate', M, 'date', 'surghist[].surg_date'),
  c('draftHospitalization', M, 'text', 'hosphist[].previous_hospitalization'),
  c('draftHospitalizationDate', M, 'date', 'hosphist[].date_previous_hospitalization'),
  c('draftAccident', M, 'text', 'accidenthist[].previous_accident_injury'),
  c('draftAccidentDate', M, 'date', 'accidenthist[].date_previous_accident_injury'),
  c('foodAllergy', M, 'select', 'allergy.food_allergy'),
  c('medicationAllergy', M, 'select', 'allergy.medication_allergy'),
  c('allergyOthers', M, 'text', 'allergy.allergy_others'),
  // "Yes (specify)" detail is sent as "Y - <detail>" in the same 500-byte field, so the box may hold 496 characters.
  c('foodAllergyDetail', M, 'text', 'allergy.food_allergy', { showWhen: { ui: 'foodAllergy', kind: 'select', option: /^Yes/ }, size: 496, required: 'Yes', options: undefined, codes: undefined, format: 'text' }),
  c('medicationAllergyDetail', M, 'text', 'allergy.medication_allergy', { showWhen: { ui: 'medicationAllergy', kind: 'select', option: /^Yes/ }, size: 496, required: 'Yes', options: undefined, codes: undefined, format: 'text' }),
  c('currentMedications', M, 'select', 'currentmed.current_medications'),
  c('currentMedicationsDetail', M, 'textarea', 'currentmed.current_medications', { showWhen: { ui: 'currentMedications', kind: 'select', option: /^Yes/ }, required: 'Yes', format: 'text' }),
  c('currentMedicationPndf', M, 'textarea', 'currentmed.current_medication_pndf'),
  c('currentMedicationNonPndf', M, 'textarea', 'currentmed.current_medication_non_pndf'),
  c('immunizationHistory', M, 'select', 'immunizationhist[].immunization_code'),

  // 3. Family Medical History
  c('cancerType', F, 'select', 'fhspecific[].mdisease_code', { expectOptions: ['Breast', 'Liver', 'Lung', 'Colorectal', 'Others (specify)'] }),
  c('otherDetails', F, 'textarea', 'fhspecific[].specific_desc'),

  // 4. Personal & Social History
  c('smoking', S, 'radio', 'sochist.is_smoker'),
  c('smokingPacksPerYear', S, 'number', 'sochist.no_cigpk', { showWhen: { ui: 'smoking', kind: 'radio', option: /^Yes/ } }),
  c('secondhandSmokeExposure', S, 'select', 'sochist.secondhand_smoke_exposure'),
  c('cigaretteSticksPerDay', S, 'number', 'sochist.cigarette_sticks_per_day'),
  c('smokingYears', S, 'number', 'sochist.smoking_years'),
  c('vapeCurrentUser', S, 'select', 'sochist.vape_current_user'),
  c('vapeCurrentYears', S, 'number', 'sochist.vape_current_years', { showWhen: { ui: 'vapeCurrentUser', kind: 'select', option: /^Yes$/ } }),
  c('vapeFormerUser', S, 'select', 'sochist.vape_former_user'),
  c('vapeFormerYears', S, 'number', 'sochist.vape_former_years', { showWhen: { ui: 'vapeFormerUser', kind: 'select', option: /^Yes$/ } }),
  c('alcohol', S, 'radio', 'sochist.is_adrinker'),
  c('alcoholBottlesPerDay', S, 'select', 'sochist.no_glasses', { showWhen: { ui: 'alcohol', kind: 'radio', option: /^Yes/ } }),
  c('alcoholDrinkerSubtype', S, 'select', 'sochist.alcohol_drinker_subtype'),
  c('alcoholTypes', S, 'select', 'sochist.alcohol_types'),
  c('alcoholIntakeYears', S, 'number', 'sochist.alcohol_intake_years'),
  c('alcoholFrequencyPerWeek', S, 'number', 'sochist.alcohol_frequency_per_week'),
  c('illicitDrugs', S, 'radio', 'sochist.ill_drug_user'),
  c('substanceAbuseFamilyMember', S, 'textarea', 'sochist.substance_abuse_family_member'),
  c('fluorideToothpasteUse', S, 'select', 'sochist.fluoride_toothpaste_use'),
  c('dentalCheckupStatus', S, 'select', 'sochist.dental_checkup_status'),
  c('dentalCheckupYear', S, 'text', 'sochist.dental_checkup_year', { showWhen: { ui: 'dentalCheckupStatus', kind: 'select', option: /^Yes/ } }),
  c('mentalHealthEventCode', S, 'select', 'sochist.mental_health_event_code'),
  c('otherMentalHealthEvent', S, 'textarea', 'sochist.other_mental_health_event', { showWhen: { ui: 'mentalHealthEventCode', kind: 'select', option: /^Others/ } }),
  c('dietaryIntakeType', S, 'select', 'sochist.dietary_intake_type'),
  c('physicalActivityStatus', S, 'select', 'sochist.physical_activity_status'),
  c('neighborhoodCommunicableDisease', S, 'textarea', 'sochist.neighborhood_communicable_disease'),
  c('breastfeedingStatus', S, 'select', 'sochist.breastfeeding_status'),

  // 5. OB-GYN History (female patient). Menstrual and pregnancy fields unlock after "Applicable".
  c('menarcheFlag', O, 'select', 'gynehist.menarche_flag', { showWhen: MENSES }),
  c('menarche', O, 'number', 'gynehist.menarche_period', { showWhen: MENSES }),
  c('lastMensPeriodFlag', O, 'select', 'gynehist.last_mens_period_flag', { showWhen: MENSES }),
  c('lastMenstrualPeriod', O, 'date', 'gynehist.last_mens_period', { showWhen: [MENSES, { ui: 'lastMensPeriodFlag', kind: 'select', option: /^Yes/ }] }),
  c('menopause', O, 'radio', 'gynehist.is_menopause', { showWhen: MENSES }),
  c('contraceptiveUseStatus', O, 'select', 'gynehist.contraceptive_use_status', { showWhen: MENSES }),
  c('birthControlMethod', O, 'select', 'gynehist.birth_ctrl_method', { showWhen: MENSES }),
  c('contraceptiveMethodDesired', O, 'select', 'gynehist.contraceptive_method_desired', { showWhen: [MENSES, { ui: 'contraceptiveUseStatus', kind: 'select', option: /wants to start/ }] }),
  c('menopauseAge', O, 'number', 'gynehist.menopause_age', { showWhen: [MENSES, { ui: 'menopause', kind: 'radio', option: /^Yes$/ }] }),
  c('gynecologicalDiseaseFlag', O, 'select', 'gynehist.gynecological_disease_flag'),
  c('gynecologicalDisease', O, 'textarea', 'gynehist.gynecological_disease', { showWhen: { ui: 'gynecologicalDiseaseFlag', kind: 'select', option: /^Yes$/ } }),
  c('gynStiFlag', O, 'select', 'gynehist.gyn_sexually_transmitted_flag'),
  c('gynStiDisease', O, 'textarea', 'gynehist.gyn_sexually_transmitted_disease', { showWhen: { ui: 'gynStiFlag', kind: 'select', option: /^Yes$/ } }),
  c('currentlyPregnant', O, 'select', 'preghist.is_currently_pregnant'),
  c('prenatalCheckupCount', O, 'select', 'preghist.prenatal_checkup_count', { showWhen: { ui: 'currentlyPregnant', kind: 'select', option: /^Yes$/ } }),
  // System-computed from LMP when currently pregnant: shown read-only.
  c('ageOfGestation', O, 'readonly', 'preghist.age_of_gestation', { showWhen: { ui: 'currentlyPregnant', kind: 'select', option: /^Yes$/ } }),
  c('expectedDeliveryDate', O, 'readonly', 'preghist.expected_date_of_delivery', { showWhen: { ui: 'currentlyPregnant', kind: 'select', option: /^Yes$/ } }),
  c('everBeenPregnant', O, 'select', 'preghist.is_applicable'),
  c('gravidity', O, 'number', 'preghist.preg_cnt', { showWhen: PREG }),
  c('parity', O, 'number', 'preghist.delivery_cnt', { showWhen: PREG }),
  c('fullTerm', O, 'number', 'preghist.full_term_cnt', { showWhen: PREG }),
  c('premature', O, 'number', 'preghist.premature_cnt', { showWhen: PREG }),
  c('abortion', O, 'number', 'preghist.abortion_cnt', { showWhen: PREG }),
  c('livingChildren', O, 'number', 'preghist.liv_children_cnt', { showWhen: PREG }),
  c('facilitatorType', O, 'select', 'facilitator.facilitator_type'),
  c('facilitatorName', O, 'text', 'facilitator.facilitator_name'),

  // 6. Vital Signs & Measurements (adult patient: BP and height are required)
  c('generalSurvey', V, 'radio', 'pegensurvey.gen_survey_id'),
  c('alteredSensoriumRemarks', V, 'textarea', 'pegensurvey.gen_survey_rem', { showWhen: { ui: 'generalSurvey', kind: 'radio', option: /^Others/ } }),
  c('bpSystolic', V, 'number', 'pepert.systolic', { required: 'Yes', sample: '120' }),
  c('bpDiastolic', V, 'number', 'pepert.diastolic', { required: 'Yes', sample: '80' }),
  c('heartRate', V, 'number', 'pepert.heart_rate', { sample: '78' }),
  c('respiratoryRate', V, 'number', 'pepert.respiratory_rate', { sample: '18' }),
  c('heightCm', V, 'number', 'pepert.height', { required: 'Yes', sample: '160' }),
  c('weightKg', V, 'number', 'pepert.weight', { sample: '60' }),
  c('temperature', V, 'number', 'pepert.temperature', { sample: '36.5' }),
  c('bmi', V, 'readonly', 'pepert.bmi'),
  // Age-limited measurements (dictionary constraint): not shown for the adult test patient.
  c('waist', V, 'number', 'pepert.waist', { notApplicable: 'only for patients aged 3 to 18 years' }),
  c('hip', V, 'number', 'pepert.hip', { notApplicable: 'only for patients aged 3 to 18 years' }),
  c('midUpperArmCirc', V, 'number', 'pepert.mid_upper_arm_circ', { notApplicable: 'only for patients aged 6 months to 5 years' }),
  c('skinfoldThickness', V, 'number', 'pepert.skinfold_thickness', { notApplicable: 'only for patients aged 6 months to 5 years' }),
  c('length', V, 'number', 'pepert.length', { notApplicable: 'only for patients aged 0 to 24 months' }),
  c('headCirc', V, 'number', 'pepert.head_circ', { notApplicable: 'only for patients aged 0 to 24 months' }),
];

/** Disease checkbox lists (Past and Family Medical History) follow the Medical Disease library. */
export const MEDICAL_DISEASES = activeCodes('Medical Disease').map((x) => x.desc);

/** Conditional controls: hidden until their trigger is chosen, then shown and (when the rule says so) required. */
export const FPE_CONDITIONAL = FPE_CONTROLS.filter((x) => x.showWhen);
