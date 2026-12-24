/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setIdsHostPost } from './idsHost.js';
import { SOURCE } from './bridge-core.js';
import { handlePassportResult } from './aimDigitize.js';
import { handleRoomsView, parseRoomsView, useRoomsView } from './roomsView.js';
import { applyDraft, discardWalls, editWalls, previewDraft, saveWalls, undoWalls, useRoomsEdit } from './roomsEdit.js';
import { moveCorner, removeWall } from './wallPlan.js';

const message = (documentId: string | null = 'plan-1') => ({
  source: SOURCE,
  type: 'ROOMS_VIEW',
  view: { storey: 'S', elevation: 4.2, document_id: documentId, rooms: [{ guid: 'G', number: '2.01', check: true }, { guid: 1 }] },
});
const WALLS = [
  { i: 0, a: [0, 0], b: [4, 0], t: 0.2 },
  { i: 1, a: [4, 0], b: [4, 3], t: 0.2 },
];

describe('rooms of a storey in the scene (AIM D-303)', () => {
  let sent: Array<Record<string, unknown>> = [];
  const answer = async (reply: Record<string, unknown>) => {
    handlePassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: sent.at(-1)!.id, ...reply });
    await new Promise((r) => setImmediate(r));
  };
  const open = async () => {
    const done = editWalls('plan-1');
    await answer({ ok: true, data: { rev: 'r1', busy: false, walls: WALLS } });
    await done;
  };

  beforeEach(() => {
    sent = [];
    setIdsHostPost((m) => sent.push(m as Record<string, unknown>));
    handleRoomsView({ source: SOURCE, type: 'ROOMS_VIEW', view: null });
    handleRoomsView(message());
  });

  it('takes the view of the host, leaves out a malformed room and ends with null', () => {
    assert.deepEqual(useRoomsView.getState().view, {
      storey: 'S', elevation: 4.2, documentId: 'plan-1', builtAt: null, rooms: [{ guid: 'G', number: '2.01', check: true }],
    });
    const rooms = [{ guid: 'G', number: '2.01' }, { guid: 'no number' }, null];
    assert.deepEqual(parseRoomsView({ ...message(), view: { storey: 'S', elevation: 0, rooms } })?.rooms, [{ guid: 'G', number: '2.01', check: false }]);
    assert.equal(parseRoomsView({ ...message(), view: { storey: 'S' } }), undefined);
    assert.equal(parseRoomsView({ ...message(), source: 'other' }), undefined);
    handleRoomsView({ source: SOURCE, type: 'ROOMS_VIEW', view: null });
    assert.equal(useRoomsView.getState().view, null);
  });

  it('sends only what changed, on the list it was made on, and closes the tools', async () => {
    await open();
    const { edit } = useRoomsEdit.getState();
    applyDraft(removeWall(edit!.draft, 'w1'));
    const done = saveWalls();
    assert.deepEqual(sent.at(-1), {
      source: SOURCE, type: 'PASSPORT_REQUEST', id: sent.at(-1)!.id, action: 'walls_change',
      payload: { document_id: 'plan-1', rev: 'r1', changes: [{ op: 'remove', i: 1 }] },
    });
    await answer({ ok: true, data: {} });
    await done;
    assert.equal(useRoomsEdit.getState().edit, null);
    // the real steps follow: the rooms are being computed until a newer model comes
    assert.equal(useRoomsEdit.getState().progress?.step, 'computing');
    handleRoomsView(message());
    assert.equal(useRoomsEdit.getState().progress?.step, 'computing');
    const next = message();
    handleRoomsView({ ...next, view: { ...next.view, built_at: '2026-12-22T14:00:00Z' } });
    assert.equal(useRoomsEdit.getState().progress?.step, 'done');
    discardWalls();
  });

  it('keeps the draft when AIM refuses it', async () => {
    await open();
    applyDraft(removeWall(useRoomsEdit.getState().edit!.draft, 'w1'));
    const done = saveWalls();
    await answer({ ok: false, error: 'the walls changed meanwhile, read them again' });
    await done;
    assert.equal(useRoomsEdit.getState().edit!.draft.walls.length, 1);
    assert.match(useRoomsEdit.getState().error!, /read them again/);
    assert.equal(useRoomsEdit.getState().busy, false);
  });

  it('takes a whole drag as one step back', async () => {
    await open();
    const start = useRoomsEdit.getState().edit!.draft;
    previewDraft(moveCorner(start, 'w0', 'b', [5, 0]));
    const end = moveCorner(start, 'w0', 'b', [6, 0]);
    previewDraft(end);
    applyDraft(end, start);
    assert.equal(useRoomsEdit.getState().edit!.past.length, 1);
    undoWalls();
    assert.equal(useRoomsEdit.getState().edit!.draft, start);
  });

  it('does not open the tools while the drawing is being read', async () => {
    const done = editWalls('plan-1');
    await answer({ ok: true, data: { rev: 'r1', busy: true, walls: WALLS } });
    await done;
    assert.equal(useRoomsEdit.getState().edit, null);
    assert.equal(useRoomsEdit.getState().note, 'reading');
  });

  it('drops the draft with another floor plan, keeps it with a new version of the same one', async () => {
    await open();
    handleRoomsView(message());
    assert.notEqual(useRoomsEdit.getState().edit, null);
    handleRoomsView(message('plan-2'));
    assert.equal(useRoomsEdit.getState().edit, null);
  });
});
