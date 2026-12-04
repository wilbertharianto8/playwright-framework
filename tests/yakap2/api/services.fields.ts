import type { FieldSpec } from '../spec/field-spec';

/** Request fields of the non-upload services (Guide 3.2, 4.2, 4.3, 4.4, 4.7). */
export const TOKEN_FIELDS: FieldSpec[] = [
  { api: 'software_cert_id', label: 'software_cert_id', type: 'string', required: 'Yes', section: '3.2' },
  { api: 'accre_no', label: 'accre_no', type: 'string', required: 'Yes', size: 9, section: '3.2', rule: 'Exactly 9 characters' },
  { api: 'secret_key', label: 'secret_key', type: 'string', required: 'Yes', section: '3.2' },
];

export const VALIDATOR_FIELDS: FieldSpec[] = [
  { api: 'patient_pin', label: 'patient_pin', type: 'string', required: 'Conditional', size: 12, format: 'pin12', section: '4.2' },
  { api: 'eff_year', label: 'eff_year', type: 'string', required: 'No', format: 'year', section: '4.2' },
  { api: 'first_name', label: 'first_name', type: 'string', required: 'Conditional', size: 30, section: '4.2' },
  { api: 'last_name', label: 'last_name', type: 'string', required: 'Conditional', size: 30, section: '4.2' },
  { api: 'middle_name', label: 'middle_name', type: 'string', required: 'No', size: 30, section: '4.2' },
  { api: 'patient_dob', label: 'patient_dob', type: 'string', required: 'Conditional', format: 'date', section: '4.2' },
];

const VERIFICATION: FieldSpec[] = [
  { api: 'patient_verification_mode', label: 'patient_verification_mode', type: 'string', required: 'Yes', size: 10, format: 'code', options: ['PCU', 'OTP', 'VALID_ID'], section: '3.10' },
  { api: 'pcu_transaction_code', label: 'pcu_transaction_code', type: 'string', required: 'Conditional', size: 20, section: '3.10' },
  { api: 'one_time_pin', label: 'one_time_pin', type: 'string', required: 'Conditional', size: 20, section: '3.10' },
  { api: 'valid_id_type', label: 'valid_id_type', type: 'string', required: 'Conditional', size: 2, section: '3.10' },
  { api: 'valid_id_image', label: 'valid_id_image', type: 'string', required: 'Conditional', section: '3.10' },
];

export const EMPANELMENT_FIELDS: FieldSpec[] = [
  { api: 'patient_pin', label: 'patient_pin', type: 'string', required: 'Yes', size: 12, format: 'pin12', section: '4.3' },
  ...VERIFICATION,
  { api: 'created_by', label: 'created_by', type: 'string', required: 'Yes', size: 150, section: '4.3' },
];

export const SELECTION_FIELDS: FieldSpec[] = [
  { api: 'patient_pin', label: 'patient_pin', type: 'string', required: 'Yes', size: 12, format: 'pin12', section: '4.4' },
  { api: 'selection_date', label: 'selection_date', type: 'string', required: 'Yes', format: 'date', section: '4.4' },
  ...VERIFICATION,
];

export const VERIFICATION_CODE_FIELDS: FieldSpec[] = [
  { api: 'patient_pin', label: 'patient_pin', type: 'string', required: 'Yes', size: 12, format: 'pin12', section: '4.7' },
  { api: 'one_time_pin', label: 'one_time_pin', type: 'string', required: 'Yes', size: 20, section: '4.7' },
  { api: 'transaction_date', label: 'transaction_date', type: 'string', required: 'Yes', format: 'date', section: '4.7' },
];
