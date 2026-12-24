/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { discardWalls, parseLastSave, undoLastSave, unsavedWalls, useRoomsEdit } from './roomsEdit.js';
import { draftOf, removeWall, type PlanWall } from './wallPlan.js';

const ROOM: PlanWall[] = [
  { i: 0, a: [0, 0], b: [4, 0], t: 0.2 },
  { i: 1, a: [4, 0], b: [4, 3], t: 0.2 },
];

describe('walls not saved yet (laptop 24 Dec: a replaced tab must not lose them)', () => {
  it('names the drawing only while its walls have a change', () => {
    const draft = draftOf(ROOM);
    const edit = { documentId: 'd1', rev: 'r1', draft, past: [], view: 'sheet' as const, page: null };
    useRoomsEdit.setState({ edit, target: { documentId: 'd1', view: 'sheet' } });
    assert.equal(unsavedWalls(), null);
    useRoomsEdit.setState({ edit: { ...edit, draft: removeWall(draft, 'w0') } });
    assert.equal(unsavedWalls(), 'd1');
    discardWalls();
    assert.equal(unsavedWalls(), null);
  });

  it('takes a saved change back only when nothing newer is being drawn (AIM D-321 point 10)', async () => {
    const draft = draftOf(ROOM);
    const lastSave = parseLastSave({ id: 's1', at: '2026-12-24T08:41:00Z', by_name: 'Dana' });
    assert.deepEqual(lastSave, { id: 's1', at: '2026-12-24T08:41:00Z', by: 'Dana' });
    assert.equal(parseLastSave(undefined), null);
    const edit = { documentId: 'd1', rev: 'r1', draft: removeWall(draft, 'w0'), past: [draft], view: 'sheet' as const, page: null, lastSave };
    useRoomsEdit.setState({ edit, busy: false });
    await undoLastSave();
    assert.equal(unsavedWalls(), 'd1');
    assert.equal(useRoomsEdit.getState().busy, false);
    discardWalls();
  });
});
