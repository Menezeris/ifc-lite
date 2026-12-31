/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Scans on the scene (AIM D-345): shown by the host, brought to the model, loaded again after the 3D view changes. */

import '@/test/setup-dom.js';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import { setGlobalRendererRef } from '@/hooks/useBCF';
import { addPointsToScanCache, registerPointCloudScanCache, removePointCloudScanCache } from '@/hooks/ingest/pointCloudScanCache';
import { registerPointCloudAlignment, retargetPointCloudDecodeOrigin, unregisterPointCloudAlignment } from '@/hooks/ingest/pointCloudAlignmentRegistry';
import { useViewerStore, type FederatedModel } from '@/store';
import { describeScans, scanViewOf, useAimScans } from './aimScans.js';
import { cancelAlignment, handleScansMessage, showScanAs, startAlignment, stopScans, toggleScan, flipUpAxis } from './scansRunner.js';
import type { PrepareGlb } from '@/hooks/modelLoadOptions.js';
import type { Point3 } from './scanPlacement.js';

const scan = { documentId: 'doc', name: 'Room', url: 'https://aim.test/scan.laz', format: 'laz' };
const list = (placement: unknown = null) => ({ type: 'SCANS_LOAD', canEdit: true, scans: [{ ...scan, placement }] });
const SHOW = { type: 'SCAN_SHOW', documentId: 'doc' };

let origin: Point3;
let handles = 0;
let surfaces = 0;
let downloads = 0;
/** Decoded points of the next scan; null = the cloud keeps no sample. */
let points: Float32Array | null = null;
let limits: (number | undefined)[] = [];
/** The last matrix of each cloud, as the renderer got it. */
const drawn = new Map<number, ArrayLike<number>>();
const realFetch = globalThis.fetch;

/** One triangle, no colours. */
const TRIANGLE_GLB = ((): ArrayBuffer => {
  const json = JSON.stringify({
    asset: { version: '2.0' }, nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }], bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ byteLength: 36 }],
  });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4));
  const out = new Uint8Array(28 + text.length + 36), view = new DataView(out.buffer);
  [0x46546c67, 2, out.length, text.length, 0x4e4f534a].forEach((v, i) => view.setUint32(i * 4, v, true));
  out.set(text, 20);
  view.setUint32(20 + text.length, 36, true);
  view.setUint32(24 + text.length, 0x004e4942, true);
  [0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((v, i) => view.setFloat32(28 + text.length + i * 4, v, true));
  return out.buffer;
})();

const newRenderer = () => ({
  isReady: () => true,
  requestRender: () => {},
  setPointCloudTransform: (h: { id: number }, m: Float32Array | Float64Array | null) => { if (m) drawn.set(h.id, m); },
});
const useRenderer = (renderer: ReturnType<typeof newRenderer>) => setGlobalRendererRef({ current: renderer } as unknown as Parameters<typeof setGlobalRendererRef>[0]);

const channel = {
  post: () => {},
  models: {
    addModel: async (file: File, options?: { federatedCache: { maxScanPoints?: number; prepareGlb?: PrepareGlb } }) => {
      if (options?.federatedCache.prepareGlb) {
        const result = await options.federatedCache.prepareGlb(await file.arrayBuffer(), async () => null, () => false);
        assert.ok(result);
        const id = `surface-${++surfaces}`;
        const { models } = useViewerStore.getState();
        useViewerStore.setState({ models: new Map(models).set(id, { id, name: file.name, visible: true, geometryResult: result.geometryResult, sourceFile: file } as unknown as FederatedModel) });
        return id;
      }
      limits.push(options?.federatedCache.maxScanPoints);
      const handle = { id: 34_400 + ++handles };
      registerPointCloudAlignment(handle, undefined);
      retargetPointCloudDecodeOrigin(newRenderer(), handle, origin);
      if (points) {
        registerPointCloudScanCache(handle.id);
        addPointsToScanCache(handle.id, { positions: points, pointCount: points.length / 3, normalState: 'absent' });
      }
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
  globalThis.fetch = (async (url: unknown) => { downloads++; return new Response(String(url).endsWith('.glb') ? TRIANGLE_GLB : 'points'); }) as typeof fetch;
  useRenderer(newRenderer());
});
afterEach(() => {
  stopScans();
  for (let i = 1; i <= handles; i++) {
    unregisterPointCloudAlignment(34_400 + i);
    removePointCloudScanCache(34_400 + i);
  }
  points = null;
  limits = [];
  useViewerStore.setState({ isMobile: false });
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

/** A room 5 x 4 m and 2.6 m high with Y up in the file: the floor and the ceiling lie across the decoded -Y. */
const lyingRoom = () => Float32Array.from({ length: 6000 }, (_, i) => {
  const n = Math.floor(i / 3), r = (k: number) => (n * k) % 1;
  return [r(0.7548) * 5, r(0.5698) * 4, n % 2 ? -2.6 : 0][i % 3];
});
const upOf = () => Array.from(drawn.get(34_400 + handles) ?? []).slice(0, 12).map((v) => Math.round(v));

it('a phone scan lying on its side is drawn upright, also after a cancelled alignment, and the button turns it back', async () => {
  points = lyingRoom();
  handleScansMessage(list(), channel);
  handleScansMessage(SHOW, channel);
  await settle();
  const upright = upOf();
  await startAlignment('doc');
  assert.equal(useAimScans.getState().align?.up, 'y');
  flipUpAxis();
  assert.equal(useAimScans.getState().align?.up, 'z');
  assert.notDeepEqual(upOf(), upright);
  cancelAlignment();
  assert.deepEqual(upOf(), upright);
});

it('a stored placement is never turned by the guess', async () => {
  points = lyingRoom();
  handleScansMessage(list({ v: 1, up: 'z', rotation: 0, translation: [0, 0, 0] }), channel);
  handleScansMessage(SHOW, channel);
  await settle();
  await startAlignment('doc');
  assert.equal(useAimScans.getState().align?.up, 'z');
});

it('a dense scan is thinned, on a phone more', async () => {
  handleScansMessage(list(), channel);
  handleScansMessage(SHOW, channel);
  await settle();
  stopScans();
  useViewerStore.setState({ isMobile: true });
  handleScansMessage(list(), channel);
  handleScansMessage(SHOW, channel);
  await settle();
  assert.deepEqual(limits, [10_000_000, 3_000_000]);
});

// ── the coloured surface (D-479) ─────────────────────────────────────────────

const pair = (placement: unknown = null) => ({ ...list(placement), scans: [{ ...scan, placement, surface: { documentId: 'glb', name: 'Room', url: 'https://aim.test/room.glb' } }] });
const placedAt = (x: number) => ({ v: 1, up: 'z', rotation: 0, translation: [x, 0, 0] });
const surfaceModel = () => useViewerStore.getState().models.get(`surface-${surfaces}`);
const surfaceStatus = () => useAimScans.getState().states['doc#surface']?.status;

it('a scan with a surface starts as the surface, and the switch shows one of the two', async () => {
  handleScansMessage(pair(), channel);
  await toggleScan('doc');
  assert.deepEqual([surfaceStatus(), status(), downloads], ['on', undefined, 1]);
  await showScanAs('doc', 'points');
  await settle();
  assert.deepEqual([surfaceStatus(), status(), downloads], ['off', 'on', 2]);
  assert.equal(surfaceModel()?.visible, false);
  await showScanAs('doc', 'surface');
  await settle();
  assert.deepEqual([surfaceStatus(), status(), downloads], ['on', 'off', 2]);
});

it('the host shows the file that was clicked, the chat picks the view and switches off', async () => {
  handleScansMessage(pair(), channel);
  handleScansMessage({ type: 'SCAN_SHOW', documentId: 'glb' }, channel);
  await settle();
  assert.deepEqual([surfaceStatus(), status()], ['on', undefined]);
  handleScansMessage(SHOW, channel);
  await settle();
  assert.deepEqual([surfaceStatus(), status()], ['off', 'on']);
  handleScansMessage({ ...SHOW, view: 'surface' }, channel);
  await settle();
  assert.deepEqual([surfaceStatus(), status()], ['on', 'off']);
  handleScansMessage({ ...SHOW, show: false }, channel);
  await settle();
  assert.deepEqual([surfaceStatus(), status()], ['off', 'off']);
});

it('a surface that is ready later is offered and does not take over the points somebody looks at (D-482)', async () => {
  const making = { ...list(null), scans: [{ ...scan, placement: null, surfaceProgress: 'making' }] };
  handleScansMessage(making, channel);
  assert.equal(describeScans(useAimScans.getState())[0].surface, 'making');
  await toggleScan('doc');
  assert.equal(status(), 'on');
  handleScansMessage(pair(), channel);
  const entry = useAimScans.getState().scans[0];
  assert.deepEqual([scanViewOf(entry, useAimScans.getState().views), entry.surfaceProgress, entry.surface?.frame], ['points', null, null]);
  await showScanAs('doc', 'surface');
  assert.deepEqual([surfaceStatus(), status()], ['on', 'off']);
});

it('a surface moves with a new placement of its scan, without a download', async () => {
  handleScansMessage(pair(placedAt(3)), channel);
  await toggleScan('doc');
  assert.equal(surfaceModel()?.geometryResult?.meshes[0].origin?.[0], 3);
  handleScansMessage(pair(placedAt(8)), channel);
  await settle();
  assert.equal(surfaceModel()?.geometryResult?.meshes[0].origin?.[0], 8);
  assert.deepEqual([surfaceStatus(), downloads], ['on', 1]);
  handleScansMessage(pair(placedAt(8)), channel);
  await settle();
  assert.equal(surfaces > 0 && [...useViewerStore.getState().models.keys()].length, 1);
});

it('the alignment works on the points and gives the surface back', async () => {
  handleScansMessage(pair(), channel);
  await toggleScan('doc');
  await startAlignment('doc');
  await settle();
  assert.ok(useAimScans.getState().align);
  assert.equal(surfaceModel()?.visible, false);
  cancelAlignment();
  await settle();
  assert.deepEqual([surfaceStatus(), status()], ['on', 'off']);
});

it('a surface without points cannot be aligned, and a removed surface is off', async () => {
  const only = { ...list(), scans: [{ ...scan, url: 'https://aim.test/room.glb', format: 'glb' }] };
  handleScansMessage(only, channel);
  await toggleScan('doc');
  assert.equal(surfaceStatus(), 'on');
  await startAlignment('doc');
  assert.equal(useAimScans.getState().align, null);
  channel.models.removeModel(`surface-${surfaces}`);
  await settle();
  assert.equal(surfaceStatus(), undefined);
});
