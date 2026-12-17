/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCE } from './bridge-core.js';
import { setIdsHostPost } from './idsHost.js';
import { handlePassportResult, setActive, stopDigitize, useAimDigitize } from './aimDigitize.js';
import { CLOSE_RING_PT, pagePoint, setElementKey, setTool, undoPoint } from './aimDigitizeEdit.js';

const DOC = 'd1';
const NEW = 'b1000000-0000-7000-8000-000000000001';

function host() {
  const sent: Array<{ action: string; payload: Record<string, unknown> }> = [];
  setIdsHostPost((msg) => {
    const { id, action, payload } = msg as { id: string; action: string; payload: Record<string, unknown> };
    sent.push({ action, payload });
    const data = action === 'add' ? { candidates: [{ id: NEW }] }
      : action === 'layers' ? { candidates: [], nodes: [], findings: [] } : {};
    queueMicrotask(() => handlePassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id, ok: true, data }));
  });
  return sent;
}

const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(() => {
  stopDigitize();
  setIdsHostPost(null);
});

describe('kreslenie pri Digitalizácii (AIM D-292 F2)', () => {
  it('miestnosť: rohy klikom, Backspace vráti roh, klik pri prvom rohu ju uzavrie, pridá a potvrdí', async () => {
    const sent = host();
    setActive(DOC);
    await settle();
    setTool('room');
    pagePoint(2, [0, 0]);
    pagePoint(2, [100, 0]);
    pagePoint(2, [50, 50]);
    undoPoint();
    pagePoint(2, [100, 80]);
    pagePoint(2, [0, 80]);
    assert.equal(useAimDigitize.getState().draft?.points.length, 4);
    pagePoint(2, [CLOSE_RING_PT - 1, 0]);
    await settle();
    const add = sent.find((s) => s.action === 'add');
    assert.deepEqual(add?.payload, { document_id: DOC, item: { kind: 'room', page: 2, outline_pt: [[0, 0], [100, 0], [100, 80], [0, 80]] } });
    assert.deepEqual(sent.find((s) => s.action === 'confirm')?.payload, { document_id: DOC, candidate_id: NEW, fields: {} });
    assert.equal(useAimDigitize.getState().draft, null);
  });

  it('prvok: klik s typom z palety; hasiaci prístroj nesie object_type', async () => {
    const sent = host();
    setActive(DOC);
    await settle();
    setElementKey('7');
    assert.equal(useAimDigitize.getState().tool, 'element');
    pagePoint(1, [10, 20]);
    await settle();
    assert.deepEqual(sent.find((s) => s.action === 'add')?.payload.item, {
      kind: 'element', page: 1, outline_pt: [10, 20], ifc_type: 'IfcFireSuppressionTerminal', predefined_type: 'USERDEFINED',
    });
    assert.deepEqual(sent.find((s) => s.action === 'confirm')?.payload.fields, { object_type: 'FireExtinguisher' });
  });

  it('pri nástroji Vybrať klik na stranu nič nekreslí', async () => {
    const sent = host();
    setActive(DOC);
    await settle();
    pagePoint(1, [1, 1]);
    await settle();
    assert.equal(sent.some((s) => s.action === 'add'), false);
    assert.equal(useAimDigitize.getState().draft, null);
  });
});
