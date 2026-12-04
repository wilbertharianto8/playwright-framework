import { defineUploadSuite } from '../../yakap2/api/upload-suite';
import sample from '../../yakap2/api/samples/medicine.json';

/** Module 5 – Medicine upload (PCAPI-IG-2.0), every field rule from Data Dictionary Annex E - Medicine. */
defineUploadSuite({ title: 'Medicine', prefix: 'MED', tag: '@yakap2-medicine', annex: 'Annex E - Medicine', path: '/api/v1/yakap-data-upload/medicine', sample });
