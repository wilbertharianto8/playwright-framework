import { defineUploadSuite } from '../../yakap2/api/upload-suite';
import sample from '../../yakap2/api/samples/diagnostic-results.json';

/** Module 4b – Diagnostic Results upload (PCAPI-IG-2.0), every field rule from Data Dictionary Annex D - Diagnostic Results. */
defineUploadSuite({ title: 'Diagnostic Results', prefix: 'DXR', tag: '@yakap2-diagnostic-results', annex: 'Annex D - Diagnostic Results', path: '/api/v1/yakap-data-upload/diagnostic-results', sample });
