import { defineUploadSuite } from '../../yakap2/api/upload-suite';
import sample from '../../yakap2/api/samples/referral.json';

/** Module 6 – Referral upload (PCAPI-IG-2.0), every field rule from Data Dictionary Annex F - Referral Request. */
defineUploadSuite({ title: 'Referral', prefix: 'REF', tag: '@yakap2-referral', annex: 'Annex F - Referral Request', path: '/api/v1/yakap-data-upload/referral', sample });
