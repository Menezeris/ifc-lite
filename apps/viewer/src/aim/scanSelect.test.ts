/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** A click on a scan (AIM D-479): the scan, or the element of the model close under it. */

import '@/test/setup-dom.js';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import type { PickOptions, PickResult, Renderer } from '@ifc-lite/renderer';
import { toGlobalIdFromModels, useViewerStore, type FederatedModel } from '@/store';
import type { BridgeModelsDeps } from './AimBridgeMount.js';
import { describeScans, parseScansLoad, useAimScans } from './aimScans.js';
import { pickScan, removeScan, startScanSelect, stopScanSelect } from './scanSelect.js';

const SCAN = 1_000, WALL = 5;
const removed: string[] = [];
const models = { removeModel: (id: string) => { removed.push(id); } } as unknown as BridgeModelsDeps;
const model = (id: string, idOffset: number, maxExpressId: number) => ({ id, name: id, visible: true, idOffset, maxExpressId }) as unknown as FederatedModel;

/** The camera looks along +x; `surface` and `wall` = their distance, null = not under the cursor. */
function renderer({ surface = null, wall = null }: { surface?: number | null; wall?: number | null }): Renderer {
  const things = [{ expressId: SCAN + 1, at: surface }, { expressId: WALL, at: wall }];
  return {
    getCamera: () => ({ getPosition: () => ({ x: 0, y: 0, z: 0 }), getTarget: () => ({ x: 9, y: 0, z: 0 }) }),
    raycastScene: (_x: number, _y: number, options?: PickOptions) => {
      const hits = things.flatMap((t) => (t.at === null || options?.hiddenIds?.has(t.expressId) ? [] : [{ expressId: t.expressId, point: { x: t.at, y: 0, z: 0 } }]));
      hits.sort((a, b) => a.point.x - b.point.x);
      return hits[0] ? { intersection: hits[0] } : null;
    },
  } as unknown as Renderer;
}
const wallHit: PickResult = { expressId: WALL };
const click = (scene: Parameters<typeof renderer>[0], hit: PickResult | null, options: PickOptions = {} as PickOptions) => pickScan(renderer(scene), 1, 1, hit, options);
const scans = () => useAimScans.getState();

beforeEach(() => {
  removed.length = 0;
  useViewerStore.setState({ models: new Map([['house', model('house', 0, 900)], ['scan-model', model('scan-model', SCAN, 10)]]), selectedEntityId: null });
  const list = parseScansLoad({ scans: [{ documentId: 'doc', name: 'Room', url: 'https://aim.test/a.laz', format: 'laz' }] });
  assert.ok(list);
  useAimScans.setState({ ...list, views: {}, align: null, states: { 'doc#surface': { status: 'on', modelId: 'scan-model' } } });
  startScanSelect(models);
});
afterEach(() => { stopScanSelect(); useAimScans.setState({ scans: [], states: {} }); useViewerStore.setState({ models: new Map(), selectedEntityId: null }); });

it('the fixture: the ids of both models lead back to them', () => {
  assert.equal(toGlobalIdFromModels(useViewerStore.getState().models, 'scan-model', 1), SCAN + 1);
});

it('a click on a surface with nothing behind, or a wall far behind, selects the scan and no element', () => {
  useViewerStore.setState({ selectedEntityId: 7 });
  assert.equal(click({ surface: 3 }, null), 'scan');
  assert.equal(scans().selected, 'doc');
  assert.equal(useViewerStore.getState().selectedEntityId, null);
  scans().select(null);
  assert.equal(click({ surface: 3, wall: 3.6 }, wallHit), 'scan');
  assert.equal(describeScans(scans())[0].selected, true);
});

it('an element close under the surface, or in front of it, is selected and the scan is let go', () => {
  for (const wall of [3.05, 2.98, 1]) {
    scans().select('doc');
    assert.equal(click({ surface: 3, wall }, wallHit), wallHit, String(wall));
    assert.equal(scans().selected, null);
  }
});

it('a click on points: the scan, or the element they were measured on', () => {
  const points: PickResult = { expressId: SCAN + 2, worldXYZ: { x: 3, y: 0, z: 0 } };
  useAimScans.setState({ states: { doc: { status: 'on', modelId: 'scan-model' } } });
  assert.equal(click({}, points), 'scan');
  assert.equal(click({ wall: 4 }, points), 'scan');
  assert.deepEqual(click({ wall: 3.1 }, points), { expressId: WALL });
});

it('a hidden scan, a load and an alignment leave clicks alone', () => {
  assert.equal(click({ surface: 3 }, null, { isStreaming: true } as PickOptions), null);
  useAimScans.setState({ states: { 'doc#surface': { status: 'off', modelId: 'scan-model' } } });
  assert.equal(click({ surface: 3 }, null), null);
  assert.equal(scans().selected, null);
});

it('hiding the scan or selecting an element elsewhere closes its card', () => {
  scans().select('doc');
  useViewerStore.setState({ selectedEntityId: WALL });
  assert.equal(scans().selected, null);
  scans().select('doc');
  scans().setState('doc#surface', { status: 'off', modelId: 'scan-model' });
  assert.equal(scans().selected, null);
});

it('take off unloads both the surface and the hidden points, and clears a failed one', () => {
  useAimScans.setState({ states: { 'doc#surface': { status: 'on', modelId: 'a' }, doc: { status: 'off', modelId: 'b' } } });
  removeScan('doc');
  assert.deepEqual(removed, ['a', 'b']);
  useAimScans.setState({ states: { doc: { status: 'error', message: 'x' } } });
  removeScan('doc');
  assert.deepEqual(scans().states, {});
});
