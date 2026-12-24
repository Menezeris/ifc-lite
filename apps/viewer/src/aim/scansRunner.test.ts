/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Scans on the scene (AIM D-345): shown by the host, brought to the model, loaded again after the 3D view changes. */

import '@/test/setup-dom.js';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import { setGlobalRendererRef } from '@/hooks/useBCF';
import { registerPointCloudAlignment, retargetPointCloudDecodeOrigin, unregisterPointCloudAlignment } from '@/hooks/ingest/pointCloudAlignmentRegistry';
import { useViewerStore, type FederatedModel } from '@/store';
import { useAimScans } from './aimScans.js';
import { handleScansMessage, startAlignment, stopScans, flipUpAxis } from './scansRunner.js';
import type { Point3 } from './scanPlacement.js';

const scan = { documentId: 'doc', name: 'Room', url: 'https://aim.test/scan.laz', format: 'laz' };
const list = (placement: unknown = null) => ({ type: 'SCANS_LOAD', canEdit: true, scans: [{ ...scan, placement }] });
const SHOW = { type: 'SCAN_SHOW', documentId: 'doc' };

let origin: Point3;
let handles = 0;
let downloads = 0;
/** The last matrix of each cloud, as the renderer got it. */
const drawn = new Map<number, ArrayLike<number>>();
const realFetch = globalThis.fetch;

const newRenderer = () => ({
  isReady: () => true,
  requestRender: () => {},
  setPointCloudTransform: (h: { id: number }, m: Float32Array | Float64Array | null) => { if (m) drawn.set(h.id, m); },
});
const useRenderer = (renderer: ReturnType<typeof newRenderer>) => setGlobalRendererRef({ current: renderer } as unknown as Parameters<typeof setGlobalRendererRef>[0]);

const channel = {
  post: () => {},
  models: {
    addModel: async (file: File) => {
      const handle = { id: 34_400 + ++handles };
      registerPointCloudAlignment(handle, undefined);
      retargetPointCloudDecodeOrigin(newRenderer(), handle, origin);
      const id = `scan-${handles}`;
      const { models } = useViewerStore.getState();
      useViewerStore.setState({ models: new Map(models).set(id, { id, name: file.name, visible: true, pointCloudHandleId: handle.id, sourceFile: file } as unknown as FederatedModel) });
      return id;
    },
    removeModel: (id: string) => {
      const models = new Map(useViewerStore.getState().models);
      models.delete(id);
      useViewerStore.setState({ models });
    },
    hasModel: () => true,
    allowUrls: (urls: string[]) => urls,
    fail: () => {},
    watchProgress: () => () => {},
  },
};

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
const status = () => useAimScans.getState().states.doc?.status;
/** Metres between the scan's own origin and the middle of the scene. */
const distance = () => { const m = drawn.get(34_400 + handles); assert.ok(m, 'the scan was placed'); return Math.hypot(m[12], m[13], m[14]); };

beforeEach(() => {
  origin = [0, 0, 0];
  downloads = 0;
  globalThis.fetch = (async () => { downloads++; return new Response('points'); }) as typeof fetch;
  useRenderer(newRenderer());
});
afterEach(() => {
  stopScans();
  for (let i = 1; i <= handles; i++) unregisterPointCloudAlignment(34_400 + i);
  useViewerStore.setState({ models: new Map() });
  setGlobalRendererRef({ current: null });
  globalThis.fetch = realFetch;
});

it('a scan the host shows is switched on, also when the list comes later', async () => {
  handleScansMessage(SHOW, channel);
  await settle();
  assert.equal(status(), undefined);
  handleScansMessage(list(), channel);
  await settle();
  assert.equal(status(), 'on');
  handleScansMessage(SHOW, channel); // on already: no second download
  await settle();
  assert.equal(downloads, 1);
});

it('a scan in map coordinates starts at the model until it is aligned, lying or standing', async () => {
  origin = [514_571, 8_683_063, -6];
  handleScansMessage(list(), channel);
  handleScansMessage(SHOW, channel);
  await settle();
  assert.ok(distance() < 1, `${distance()} m away`);
  await startAlignment('doc');
  flipUpAxis();
  assert.ok(distance() < 1, `${distance()} m away after the flip`);
});

it('a stored placement and a scan near the model are left where they are', async () => {
  handleScansMessage(list({ v: 1, up: 'z', rotation: 0, translation: [5000, 0, 0] }), channel);
  handleScansMessage(SHOW, channel);
  await settle();
  assert.equal(distance(), 5000);
  stopScans();
  origin = [30, 40, 0];
  handleScansMessage(list(), channel);
  handleScansMessage(SHOW, channel);
  await settle();
  assert.equal(distance(), 50);
});

it('a new 3D view gets the scan again without a second download', async () => {
  handleScansMessage(list({ v: 1, up: 'z', rotation: 0, translation: [3, 4, 0] }), channel);
  handleScansMessage(SHOW, channel);
  await settle();
  const first = handles;
  useRenderer(newRenderer());
  useViewerStore.setState({ pointCloudAssetCount: useViewerStore.getState().pointCloudAssetCount + 1 });
  await settle();
  assert.equal(handles, first + 1);
  assert.equal(status(), 'on');
  assert.equal(distance(), 5);
  assert.equal(downloads, 1);
});
