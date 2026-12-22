/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readProposals } from './proposalRead.js';

const psets: Record<number, Record<string, unknown>> = {
  1: { Stav: 'Návrh', NavrhId: 'c1', VykresId: 'd1', Istota: 90 },
  2: { Stav: 'Prijatý', NavrhId: 'c2', VykresId: 'd1' },
  3: { Stav: { value: 'Návrh' }, NavrhId: { value: 'c3' }, VykresId: 'd2' },
  4: {},
  5: { Stav: 'Návrh', NavrhId: 'c1', VykresId: 'd1' },
};
const reader = { getPropertyValue: (id: number, pset: string, prop: string) => (pset === 'AIM_Digitalizacia' ? psets[id]?.[prop] : undefined) };

describe('readProposals (feedback 23: proposals in the model)', () => {
  it('takes only open proposals, once per candidate, with confidence', () => {
    assert.deepEqual(readProposals(reader, [1, 2, 3, 4, 5], new Set()), [
      { globalId: 1, candidateId: 'c1', documentId: 'd1', confidence: 90 },
      { globalId: 3, candidateId: 'c3', documentId: 'd2', confidence: null },
    ]);
  });
  it('leaves out the ones decided in this session', () => {
    assert.deepEqual(readProposals(reader, [1, 3], new Set(['c1'])).map((p) => p.candidateId), ['c3']);
  });
});
