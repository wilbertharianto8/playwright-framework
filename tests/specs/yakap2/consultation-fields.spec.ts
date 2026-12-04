import { test } from '../../yakap2/fixtures';
import { ddRows } from '../../yakap2/spec/dictionary';

/**
 * Module 3 – Consultation field validation against Data Dictionary Annex B (272 fields).
 *
 * BLOCKED (04/12/2026): "Add Consultation" saves a draft on the server (POST forms/draft) before the
 * form opens. With writes blocked the form does not open; with a mocked draft response the form opens
 * but the steps could not be walked within the time limit. Field checks need either a test patient
 * whose drafts may be created, or a way to open the form without saving.
 */
const FIELDS = ddRows('Annex B - Consultation').length;

test.describe('YAKAP 2.0 - Consultation fields', { tag: ['@yakap2', '@yakap2-ui', '@yakap2-consultation'] }, () => {
  test.fixme(`TC-YK2-CON-ALL ${FIELDS} Consultation fields follow the Data Dictionary`, {
    tag: '@TC-YK2-CON-ALL',
    annotation: { type: 'blocked', description: 'Add Consultation creates a server draft (POST forms/draft); form cannot be opened without writing data' },
  }, async () => {});

  // Modules 4-6 are steps inside the same Consultation drawer (Diagnostic Request > Diagnostic Results > Medicine > Referral).
  for (const [id, annex, title] of [
    ['DXQ', 'Annex C - Diagnostic Request', 'Diagnostic Request'],
    ['DXR', 'Annex D - Diagnostic Results', 'Diagnostic Results'],
    ['MED', 'Annex E - Medicine', 'Medicine'],
    ['REF', 'Annex F - Referral Request', 'Referral'],
  ] as const) {
    test.fixme(`TC-YK2-${id}-ALL ${ddRows(annex).length} ${title} fields follow the Data Dictionary`, {
      tag: `@TC-YK2-${id}-ALL`,
      annotation: { type: 'blocked', description: `${title} is a step of the Consultation form, which only opens after Add Consultation creates a server draft (POST forms/draft)` },
    }, async () => {});
  }
});
