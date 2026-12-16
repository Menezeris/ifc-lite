/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { drawsOn, nextStoreyElevation, parseLength, parseSheetMeta, scaleOptions, sheetSaveBody } from './sheetMeta.js';

const S1 = { id: 's1', name: '1NP', elevation: 0 };
const S2 = { id: 's2', name: '2NP', elevation: 3.2 };

describe('sheetMeta (AIM D-292 F2)', () => {
  it('reads the stored sheet before the proposal, storeys by elevation', () => {
    const m = parseSheetMeta({
      sheet: { storey_id: 's2', discipline: 'hvac', sheet_type: 'plan', scale: 50 },
      storeys: [S2, S1],
      proposal: { floor: { storey_id: 's1' }, scale: { value: 100 } },
    });
    assert.deepEqual(m, { confirmed: true, storeyId: 's2', discipline: 'hvac', sheetType: 'plan', scale: 50, storeys: [S1, S2] });
  });

  it('falls back to the proposal, or to the only storey, and drops unknown ids', () => {
    const m = parseSheetMeta({ sheet: null, storeys: [S1, S2], proposal: { floor: { storey_id: 's2' }, scale: { value: 100 }, discipline: null } });
    assert.equal(m?.confirmed, false);
    assert.equal(m?.storeyId, 's2');
    assert.equal(m?.scale, 100);
    assert.equal(m?.discipline, 'architecture');
    assert.equal(parseSheetMeta({ sheet: null, storeys: [S1], proposal: {} })?.storeyId, 's1');
    assert.equal(parseSheetMeta({ sheet: null, storeys: [S1, S2], proposal: { floor: { storey_id: 'x' } } })?.storeyId, null);
    assert.equal(parseSheetMeta({ nope: 1 }), null);
  });

  it('saves the whole sheet with the change, nothing without a storey', () => {
    const m = parseSheetMeta({ sheet: null, storeys: [S1, S2], proposal: { scale: { value: 100 } } })!;
    assert.equal(sheetSaveBody(m, { scale: 50 }), null);
    assert.deepEqual(sheetSaveBody(m, { storeyId: 's1' }), { storey_id: 's1', discipline: 'architecture', sheet_type: 'plan', scale: 100 });
    assert.deepEqual(sheetSaveBody({ ...m, storeyId: 's2' }, { scale: null }), { storey_id: 's2', discipline: 'architecture', sheet_type: 'plan', scale: null });
    assert.deepEqual(sheetSaveBody({ ...m, storeyId: 's2' }, { sheetType: 'section' }), { storey_id: 's2', discipline: 'architecture', sheet_type: 'section', scale: 100 });
    assert.equal(drawsOn('plan'), true);
    assert.equal(drawsOn('section'), false);
  });

  it('offers common scales plus the stored one, and the next storey 3 m above the top', () => {
    assert.deepEqual(scaleOptions(75), [50, 75, 100, 200, 500]);
    assert.deepEqual(scaleOptions(null), [50, 100, 200, 500]);
    assert.equal(nextStoreyElevation([]), 0);
    assert.equal(nextStoreyElevation([S1, S2]), 6.2);
  });

  it('reads a calibration length with a decimal comma and units', () => {
    assert.equal(parseLength('33,5m'), 33.5);
    assert.equal(parseLength(' 33.5 m '), 33.5);
    assert.equal(parseLength('3350 mm'), 3.35);
    assert.equal(parseLength('335cm'), 3.35);
    assert.equal(parseLength('0'), null);
    assert.equal(parseLength('dlhé'), null);
  });
});
