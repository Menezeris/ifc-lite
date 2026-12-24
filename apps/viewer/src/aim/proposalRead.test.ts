/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseProposals, readProposals } from './proposalRead.js';

const open = parseProposals({
  proposals: [
    { ifc_guid: 'g1', candidate_id: 'c1', document_id: 'd1', confidence: 0.9 },
    { ifc_guid: 'g3', candidate_id: 'c3', document_id: 'd2', confidence: null },
    { ifc_guid: 'g4', candidate_id: 5 },
    null,
  ],
});
const elements = [
  { globalId: 1, guid: 'g1' }, { globalId: 2, guid: 'g2' }, { globalId: 3, guid: 'g3' }, { globalId: 4, guid: null }, { globalId: 5, guid: 'g1' },
];

describe('readProposals (feedback 23: proposals in the model)', () => {
  it('takes only the elements AIM calls proposals, once per candidate, with confidence', () => {
    assert.deepEqual(readProposals(open, elements, new Set()), [
      { globalId: 1, candidateId: 'c1', documentId: 'd1', confidence: 90 },
      { globalId: 3, candidateId: 'c3', documentId: 'd2', confidence: null },
    ]);
  });
  it('carries the comment of a proposal sent back to the AI', () => {
    const back = parseProposals({ proposals: [{ ifc_guid: 'g1', candidate_id: 'c1', document_id: 'd1', confidence: 0.9, rework: 'Dvere nie sú stena' }] });
    assert.equal(back.get('g1')?.rework, 'Dvere nie sú stena');
  });
  it('leaves out the ones decided in this session and stands an unexpected answer', () => {
    assert.deepEqual(readProposals(open, elements, new Set(['c1'])).map((p) => p.candidateId), ['c3']);
    assert.equal(parseProposals(undefined).size, 0);
  });
});
