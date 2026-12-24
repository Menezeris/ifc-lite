/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DigitizeLayers, Pt } from './digitizePlan.js';
import { changeOutline, chosenRoom, outlineForAnswer, outlineKey, showOutline, useRoomOutline } from './roomOutlineEdit.js';

const RING: Pt[] = [[0, 0], [100, 0], [100, 60], [0, 60]];
const WIDER: Pt[] = [[0, 0], [120, 0], [120, 60], [0, 60]];
const layers = (over: { source?: string; ring?: Pt[]; node?: boolean } = {}): DigitizeLayers => ({
  candidates: [{ id: 'c1', page: 1, kind: 'room', outline_pt: RING, label: '1.01', long_name: 'Hala', ifc_type: null, confidence: 1, state: 'proposed', node_id: over.node === false ? null : 'n1', source: over.source ?? 'vector' }],
  nodes: over.node === false ? [] : [{ id: 'n1', object_type: 'space', name: '1.01', plan: { page: 1, outline_pt: over.ring ?? RING, area_m2: 24, printed_area_m2: 25 } }],
  findings: [],
});
const key = (k: string, ctrlKey = false) => ({ key: k, ctrlKey, metaKey: false, altKey: false, shiftKey: false });

describe('the outline of the chosen room (AIM D-321)', () => {
  it('knows whether its walls give it, a person shaped it or drew it', () => {
    assert.equal(chosenRoom('d', layers(), 'c1', null)?.origin, 'computed');
    const shaped = chosenRoom('d', layers({ ring: WIDER }), null, 'n1');
    assert.deepEqual([shaped?.origin, shaped?.ring, shaped?.printedM2], ['shaped', WIDER, 25]);
    assert.equal(chosenRoom('d', layers({ source: 'manual' }), 'c1', null)?.origin, 'drawn');
    assert.equal(chosenRoom('d', layers(), null, null), null);
  });

  it('takes the keys only while something is changed, and Escape drops it', () => {
    showOutline(chosenRoom('d', layers(), 'c1', null));
    assert.equal(outlineKey(key('Enter')), false); // Enter accepts the proposal then
    changeOutline(WIDER);
    changeOutline([...WIDER].reverse());
    assert.equal(outlineKey(key('z', true)), true);
    assert.deepEqual(useRoomOutline.getState().ring, WIDER);
    assert.equal(outlineKey(key('Tab')), false);
    assert.equal(outlineKey(key('Escape')), true);
    assert.deepEqual([useRoomOutline.getState().ring, useRoomOutline.getState().steps], [RING, []]);
    showOutline(null);
  });

  it('gives a proposal that has no room yet its changed outline with the answer, never a crossed one', async () => {
    showOutline(chosenRoom('d', layers({ node: false }), 'c1', null));
    assert.deepEqual(await outlineForAnswer('c1'), {});
    changeOutline(WIDER);
    assert.deepEqual(await outlineForAnswer('c1'), { outline_pt: WIDER });
    assert.deepEqual(await outlineForAnswer('other'), {});
    changeOutline([[0, 0], [100, 60], [100, 0], [0, 60]]);
    assert.equal(await outlineForAnswer('c1'), null);
    showOutline(null);
  });
});
