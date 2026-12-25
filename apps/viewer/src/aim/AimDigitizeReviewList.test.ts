/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { candidateText, checkReason, elementGroups, reviewGroups } from './digitizeReview.js';
import type { DigitizeCandidate } from './digitizePlan.js';

const c = (id: string, kind: 'room' | 'element', extra: Partial<DigitizeCandidate> = {}): DigitizeCandidate => ({
  id, page: 1, kind, outline_pt: [0, 0], label: null, long_name: null, ifc_type: null, confidence: 0.9, state: 'proposed', ...extra,
});

describe('review list', () => {
  it('says why the AI check doubts a proposal', () => {
    const t = (k: string) => k.replace('aimFork.digitize.check.', '');
    assert.equal(checkReason(c('a', 'element', { ai_check: { verdict: 'wrong', issue: 'not_in_drawing', note: 'len text' } }), t),
      'wrong - issue.not_in_drawing (len text)');
    assert.equal(checkReason(c('b', 'room', { ai_check: { verdict: 'missing' } }), t), 'missing');
    assert.equal(checkReason(c('c', 'room'), t), null);
    assert.equal(checkReason(c('d', 'room', { ai_check: { verdict: 'odd' as 'wrong' } }), t), null);
  });

  it('says what each proposal is', () => {
    assert.equal(candidateText(c('a', 'room', { label: '1.01', long_name: 'Kuchyňa' })), '1.01 Kuchyňa');
    assert.equal(candidateText(c('b', 'element', { ifc_type: 'IfcDoor', label: 'D1' })), 'Door D1');
    assert.equal(candidateText(c('b', 'element', { ifc_type: 'IfcSanitaryTerminal', label: null })), 'Sanitary Terminal');
    assert.equal(candidateText(c('b', 'element', { ifc_type: 'IfcAirTerminal', label: 'V1' }), (k) => (k === 'aimFork.class.IfcAirTerminal' ? 'Vyústka' : k)), 'Vyústka V1');
    assert.equal(candidateText(c('c', 'element')), '?');
  });

  it('lists rooms before elements, only proposed ones of the page, lowest confidence first', () => {
    const g = reviewGroups([
      c('e1', 'element', { confidence: 0.4 }),
      c('r1', 'room', { confidence: 0.9 }),
      c('r2', 'room', { confidence: 0.3 }),
      c('done', 'room', { state: 'confirmed' }),
      c('p2', 'room', { page: 2 }),
    ], 1);
    assert.deepEqual(g.rooms.map((x) => x.id), ['r2', 'r1']);
    assert.deepEqual(g.elements.map((x) => x.id), ['e1']);
  });

  it('groups elements by class and tag, in review order (D-292 step 7)', () => {
    const g = elementGroups([
      c('d1', 'element', { ifc_type: 'IfcDoor', label: 'DD02' }),
      c('w1', 'element', { ifc_type: 'IfcWindow', label: 'O1' }),
      c('d2', 'element', { ifc_type: 'IfcDoor', label: 'DD02' }),
      c('d3', 'element', { ifc_type: 'IfcDoor', label: 'DD01' }),
    ]);
    assert.deepEqual(g.map((x) => [x.text, x.items.map((i) => i.id)]), [
      ['Door DD02', ['d1', 'd2']],
      ['Window O1', ['w1']],
      ['Door DD01', ['d3']],
    ]);
  });
});
