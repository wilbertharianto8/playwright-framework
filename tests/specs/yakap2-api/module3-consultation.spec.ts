import { defineUploadSuite } from '../../yakap2/api/upload-suite';
import sample from '../../yakap2/api/samples/consultation.json';

/** Module 3 – Consultation upload (PCAPI-IG-2.0), every field rule from Data Dictionary Annex B - Consultation. */
defineUploadSuite({ title: 'Consultation', prefix: 'CON', tag: '@yakap2-consultation', annex: 'Annex B - Consultation', path: '/api/v1/yakap-data-upload/consultation', sample });
