import { ddRow, toFieldSpec } from './dictionary';
import type { FieldSpec } from './field-spec';

/**
 * Registration screen -> Data Dictionary Annex A (rev20261026).
 * Only the screen mapping lives here; size, required flag, format and library codes come from the dictionary.
 * (Before 12/04/2026 these rules were typed in from Implementation Guide 4.6.1.)
 */
const A = 'Annex A - FPE' as const;
const f = (ui: string, path: string, extra: Partial<FieldSpec> = {}): FieldSpec => ({ ...toFieldSpec(ddRow(A, path), A), ui, ...extra });

export const REGISTRATION_FIELDS: FieldSpec[] = [
  // Profile / facility and service
  f('assignmentStatus', 'enlistment.assignment_status'),
  f('methodOfServiceDelivery', 'profile.method_of_service_delivery'),
  f('patientVerificationMode', 'profile.patient_verification_mode'),
  f('pcuTransactionCode', 'profile.pcu_transaction_code'),
  f('mcaFlag', 'profile.mca_flag'),

  // Identity from the PhilHealth masterlist (read-only)
  f('clientType', 'enlistment.patient_type', { readOnly: true }),
  f('pin', 'enlistment.patient_pin', { readOnly: true }),
  f('clientlastName', 'enlistment.patient_lname', { readOnly: true }),
  f('clientfirstName', 'enlistment.patient_fname', { readOnly: true }),
  f('clientmiddleName', 'enlistment.patient_mname', { readOnly: true }),
  f('clientdateOfBirth', 'enlistment.patient_dob', { readOnly: true }),
  f('sex', 'enlistment.patient_sex', { readOnly: true }),

  // Editable patient information
  f('clientExtension', 'enlistment.patient_extname'),
  f('mobileNumber', 'enlistment.patient_mobile_no'),
  f('landlineNumber', 'enlistment.patient_alt_mobile_no'), // screen label "Alternate Mobile Number"
  f('gender', 'enlistment.gender'),
  f('civilStatus', 'enlistment.civil_status'),
  f('religion', 'enlistment.religion'),
  f('occupation', 'enlistment.occupation'),
  f('pwdId', 'enlistment.pwd_id_no'),
  f('emailAddress', 'enlistment.email_address'),

  // Addresses (PSGC codes)
  f('permanentProvince', 'enlistment.permanent_address_province_code'),
  f('permanentMunicipality', 'enlistment.permanent_address_municipality_code'),
  f('permanentBarangay', 'enlistment.permanent_address_barangay_code'),
  f('permanentAddressDetails', 'enlistment.permanent_address_other_details'),
  f('currentProvince', 'enlistment.current_address_province_code'),
  f('currentMunicipality', 'enlistment.current_address_municipality_code'),
  f('currentBarangay', 'enlistment.current_address_barangay_code'),
  f('currentAddressDetails', 'enlistment.current_address_other_details'),

  // Guardian (required when patient_type = DD)
  f('guardianName', 'guardian.guardian_name'),
  f('guardianAge', 'guardian.guardian_age'),
  f('guardianSex', 'guardian.guardian_sex'),
  f('guardianBirthday', 'guardian.guardian_birthday'),
  f('guardianContactNo', 'guardian.guardian_contact_no'),
  f('guardianRelationship', 'guardian.guardian_relationship'),
  f('guardianPin', 'guardian.guardian_pin'),
];

/** Guardian fields required for a dependent (guardian_pin is optional). */
export const GUARDIAN_FIELDS = REGISTRATION_FIELDS.filter((x) => x.api.startsWith('guardian.') && x.required === 'Conditional');
