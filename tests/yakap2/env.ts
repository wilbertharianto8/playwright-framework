/** RING Embrace – YAKAP 2.0 build (set in .env locally, or as GitHub secrets). */
export const YAKAP2_BASE_URL = slash(process.env.YAKAP2_BASE_URL || 'https://ring-dev.com/Embrace_YAKAP2.0/');
export const YAKAP2_USERNAME = process.env.YAKAP2_USERNAME || process.env.EMBRACE_USERNAME || '';
export const YAKAP2_PASSWORD = process.env.YAKAP2_PASSWORD || process.env.EMBRACE_PASSWORD || '';
export const HAS_CREDENTIALS = !!(YAKAP2_USERNAME && YAKAP2_PASSWORD);
/** Backend API that the Angular app calls; write calls to it are blocked during field tests. */
export const YAKAP2_API = process.env.YAKAP2_API_BASE || 'https://ring-dev.com/EmbraceApi_UAT/public/api';

function slash(u: string) { return u.endsWith('/') ? u : `${u}/`; }
