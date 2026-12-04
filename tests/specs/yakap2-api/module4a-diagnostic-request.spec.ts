import { defineUploadSuite } from '../../yakap2/api/upload-suite';
import sample from '../../yakap2/api/samples/diagnostic-request.json';

/** Module 4a – Diagnostic Request upload (PCAPI-IG-2.0), every field rule from Data Dictionary Annex C - Diagnostic Request. */
defineUploadSuite({ title: 'Diagnostic Request', prefix: 'DXQ', tag: '@yakap2-diagnostic-request', annex: 'Annex C - Diagnostic Request', path: '/api/v1/yakap-data-upload/diagnostic-request', sample });
