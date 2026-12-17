/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { recordDocuments, type IfcRecordDocument } from './aimRecordDocs.js';
import type { SelectionDocument } from './documentsQuery.js';

type Doc = { id: string; url: string; name: string; meta?: Record<string, string> };
const plan: Doc = { id: 'd1', url: 'https://aim/d1.pdf', name: 'D.1.1.03 Pôdorys 3NP', meta: { Identifikácia: 'OCB_SO01_ASR_D-1-1-03_PODORYS_3NP' } };
const pbr: Doc = { id: 'd2', url: 'https://aim/d2.pdf', name: 'D.1.3.04 Pôdorys 3NP PBR' };
const aim = (doc: Doc, extra: Partial<SelectionDocument<Doc>> = {}): SelectionDocument<Doc> => ({
  key: `${doc.id}::0`, name: doc.name, doc, href: `/doc/${doc.id}`, ...extra,
});
const ifcPlan: IfcRecordDocument = {
  name: 'D.1.1.03 Pôdorys 3NP', identification: 'OCB_SO01_ASR_D-1-1-03_PODORYS_3NP',
  location: '../Dokumentacia/OCB_SO01_ASR_D-1-1-03_PODORYS_3NP.pdf', expressId: 77,
};

describe('recordDocuments (AIM D-278, one row per document)', () => {
  it('merges the IFC reference into the AIM entry of the same library document', () => {
    const rows = recordDocuments([aim(plan, { via: 'priamo' }), aim(pbr, { via: 'cez zónu N3.01', aim: true })], [ifcPlan], [plan, pbr]);
    assert.deepEqual(rows.map((r) => [r.name, r.aim?.doc?.id ?? null, r.ifc?.expressId ?? null]), [
      ['D.1.1.03 Pôdorys 3NP', 'd1', 77],
      ['D.1.3.04 Pôdorys 3NP PBR', 'd2', null],
    ]);
  });
  it('pairs by the library document even when the names differ', () => {
    const renamed = { ...plan, name: 'Pôdorys 3. NP (ASR)' };
    const rows = recordDocuments([aim(renamed)], [ifcPlan], [renamed]);
    assert.deepEqual(rows.map((r) => [r.name, r.ifc?.expressId ?? null]), [['Pôdorys 3. NP (ASR)', 77]]);
  });
  it('pairs by name when the library has no identification, preferring the direct entry', () => {
    const bare = { ...plan, meta: undefined };
    const rows = recordDocuments([aim(bare, { via: 'cez zónu', aim: true, key: 'k1' }), aim(bare, { via: 'priamo', key: 'k2' })], [{ name: 'd.1.1.03 podorys 3np' }], [bare]);
    assert.deepEqual(rows.map((r) => [r.key, Boolean(r.ifc)]), [['k1', false], ['k2', true]]);
  });
  it('keeps an IFC reference AIM does not know as its own row, with its library document when it points to one', () => {
    const rows = recordDocuments([], [ifcPlan, { identification: 'X-9', location: 'x9.pdf' }], [plan]);
    assert.deepEqual(rows.map((r) => [r.key, r.name, r.doc?.id ?? null]), [
      ['ifc:77', 'D.1.1.03 Pôdorys 3NP', 'd1'],
      ['ifc:1', 'X-9', null],
    ]);
  });
  it('an AIM entry takes one IFC reference only', () => {
    const rows = recordDocuments([aim(plan)], [ifcPlan, { ...ifcPlan, expressId: 78 }], [plan]);
    assert.deepEqual(rows.map((r) => r.key), ['d1::0', 'ifc:78']);
  });
});
