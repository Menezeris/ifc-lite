/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { useViewerStore } from '@/store';
import { wireSiteNotes } from './siteNoteBridge.js';
import { setSiteNotePost, useSiteNotePlace, type SiteNotePlaceMessage } from './siteNotePlace.js';

const initialCamera = useViewerStore.getState().cameraCallbacks;
const box = (at: number) => ({ min: { x: at, y: 0, z: 0 }, max: { x: at + 2, y: 1, z: 2 } });

afterEach(() => {
  setSiteNotePost(null);
  useViewerStore.setState({ cameraCallbacks: initialCamera, models: new Map(), selectedEntity: null });
});

it('takes the point of the clicked element, not of the one selected before (AIM D-362)', async () => {
  // As the viewport: the bounds belong to the selection of the last render, which follows the store's update.
  let drawn = 1;
  useViewerStore.setState({
    models: new Map([['m', { id: 'm', ifcDataStore: { entities: { getGlobalId: (id: number) => `GUID-${id}` } } }]]) as never,
    selectedEntity: { modelId: 'm', expressId: 1 },
    cameraCallbacks: { ...initialCamera, selectionBounds: () => box(drawn * 10) },
  });
  const sent: SiteNotePlaceMessage[] = [];
  wireSiteNotes((message) => sent.push(message));
  useSiteNotePlace.getState().setAvailable(true);
  useSiteNotePlace.getState().start();

  useViewerStore.setState({ selectedEntity: { modelId: 'm', expressId: 2 } });
  drawn = 2;
  await new Promise((done) => { setTimeout(done, 5); });

  assert.equal(sent.length, 1);
  assert.equal(sent[0].guid, 'GUID-2');
  assert.deepEqual(sent[0].world, { x: 21, y: 0.5, z: 1 });
  assert.equal(useSiteNotePlace.getState().placing, false);
});
