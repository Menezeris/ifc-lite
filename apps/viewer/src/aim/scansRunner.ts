/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * LiDAR scans (AIM D-345), the working part: download on the first switch-on, the scan as one more model of the scene,
 * its placement, and the two-point alignment. Loaded on the first `SCANS_LOAD`, never at boot.
 *
 * During an alignment only one side is on the scene: first the scan (its two points are inside the rooms, behind the
 * model's walls), then the model. What was visible before comes back at the end. The points are what is measured, so a
 * scan shown as a surface (D-479, `scanSurfaceRunner.ts`) turns to its points for the alignment, and back.
 */

import { getGlobalRenderer } from '@/hooks/useBCF';
import { getPointCloudScanSample } from '@/hooks/ingest/pointCloudScanCache';
import { hostPlacedCloud, setHostScanPlacement, type PointCloudTransformTarget } from '@/hooks/ingest/pointCloudAlignmentRegistry';
import { resolveEntityRef, useViewerStore } from '@/store';
import type { BridgeModelsDeps } from './AimBridgeMount.js';
import { hasPoints, isScanModel, parseScansLoad, scanKey, scanViewOf, useAimScans, type ScanAlignment, type ScanEntry, type ScanView } from './aimScans.js';
import { SOURCE } from './bridge-core.js';
import { downloadScan, inScanQueue, scanQueue } from './scanFiles.js';
import { modelPointAt, modelPointOnScene, parseScanPlacement, scanPointAt, scanPointOnScene, upright, type ScanPlacement, type ScanUpAxis } from './scanPlacement.js';
import { startScanSelect, stopScanSelect } from './scanSelect.js';
import { solveScanPlacement } from './scanSolve.js';
import { followSurfaces, forgetSurfaces, replaceSurfaces, toggleSurface } from './scanSurfaceRunner.js';
import { guessUpAxis } from './scanUpAxis.js';

interface Channel { models: BridgeModelsDeps; post: (msg: object) => void }

let channel: Channel | null = null;
let stopWatching: (() => void) | null = null;
/** What each scan is drawn with (`aligned`: from picked points, now or stored); the renderer and the handle it was applied to. */
const placed = new Map<string, { placement: ScanPlacement | null; aligned: boolean; handle: number | null; renderer: unknown }>();
/** Not aligned and lying on its side by its points: drawn upright. Never saved, the button of the alignment overrules it. */
const stood = new Map<string, ScanPlacement>();
/** Visibility before the alignment. */
let before: Map<string, boolean> | null = null;

const scans = () => useAimScans.getState();
const store = () => useViewerStore.getState();
const entryOf = (documentId: string) => scans().scans.find((s) => s.documentId === documentId);

function modelIdOf(documentId: string): string | null {
  const state = scans().states[documentId];
  return state && 'modelId' in state ? state.modelId : null;
}

/** Metres; a scan that starts further from the model has coordinates of its own (a map, a survey), not a place in it. */
const FAR = 1000;

/** Nobody can pick a point of a scan drawn a continent away: until it is aligned, such a scan starts at the model. */
function bringNear(renderer: PointCloudTransformTarget, handle: number, placement: ScanPlacement | null): void {
  const { matrix, origin, offset } = hostPlacedCloud(handle);
  if (Math.hypot(matrix[12], matrix[13], matrix[14]) <= FAR) return;
  const up = placement?.up ?? 'z';
  const at = modelPointAt({ x: 0, y: 0, z: 0 }, offset);
  const from = upright(up, origin);
  setHostScanPlacement(renderer, handle, { v: 1, up, rotation: 0, translation: [at[0] - from[0], at[1] - from[1], at[2] - from[2]] });
}

function draw(documentId: string): void {
  const modelId = modelIdOf(documentId);
  const handle = modelId ? store().models.get(modelId)?.pointCloudHandleId : undefined;
  const renderer = getGlobalRenderer();
  const entry = placed.get(documentId);
  if (handle === undefined || !renderer || !entry) return;
  setHostScanPlacement(renderer, handle, entry.placement);
  if (!entry.aligned) bringNear(renderer, handle, entry.placement);
  entry.handle = handle;
  entry.renderer = renderer;
  renderer.requestRender();
}

function place(documentId: string, placement: ScanPlacement | null, aligned = placement !== null): void {
  placed.set(documentId, { placement, aligned, handle: null, renderer: null });
  draw(documentId);
}

/**
 * A streamed cloud lives only in the renderer: the viewer draws the models again after a new 3D view (the narrow pane
 * turned into the full page) or a lost graphics device, a scan it does not. So it is loaded again,
 * from the file the model came from and not from the network.
 */
function reloadLost(): void {
  const renderer = getGlobalRenderer();
  if (!renderer?.isReady()) return;
  for (const [documentId, entry] of [...placed]) {
    const modelId = modelIdOf(documentId);
    const model = modelId ? store().models.get(modelId) : undefined;
    if (!modelId || !model || entry.renderer === null) continue;
    if (entry.renderer === renderer && model.pointCloudHandleId !== undefined) continue;
    if (scans().align?.documentId === documentId) endAlignment();
    const { visible, sourceFile } = store().models.get(modelId) ?? model;
    channel?.models.removeModel(modelId); // the watcher below forgets the scan
    if (visible) void togglePoints(documentId, sourceFile instanceof File ? sourceFile : undefined);
  }
}

/** Follows the federation: a removed scan is off, a scan streamed again (new handle) gets its placement back. */
function watchModels(): void {
  stopWatching ??= useViewerStore.subscribe((state, previous) => {
    // A new renderer reports its (empty) list of clouds once it is ready.
    if (state.models !== previous.models || state.pointCloudAssetCount !== previous.pointCloudAssetCount) queueMicrotask(reloadLost);
    if (state.models === previous.models) return;
    if (!before) followSurfaces();
    if (channel && !scans().align && state.models.size !== previous.models.size) replaceSurfaces(channel.models);
    for (const [documentId, entry] of placed) {
      const modelId = modelIdOf(documentId);
      if (!modelId) continue;
      const model = state.models.get(modelId);
      if (!model) {
        placed.delete(documentId);
        scans().setState(documentId, null);
        if (scans().align?.documentId === documentId) endAlignment();
        continue;
      }
      // Not aligned yet: a model that came or went may have moved the frame it was brought to.
      const again = !entry.aligned && !scans().align && state.models.size !== previous.models.size;
      if (model.pointCloudHandleId !== undefined && (again || model.pointCloudHandleId !== entry.handle)) draw(documentId);
      const status = model.visible ? 'on' : 'off';
      if (!before && scans().states[documentId]?.status !== status) scans().setState(documentId, { status, modelId });
    }
  });
}

/**
 * A phone writes tens of millions of points of one room (47.8 million in 97 MB), several in every millimetre. More than
 * this shows nothing new and only slows the view down; the file keeps them all.
 */
const maxPoints = () => (store().isMobile ? 3_000_000 : 10_000_000);

/** The placement a scan starts with: the stored one, else upright when the points say it lies on its side. */
function begin(documentId: string, modelId: string, stored: ScanPlacement | null): void {
  stood.delete(documentId);
  const handle = store().models.get(modelId)?.pointCloudHandleId;
  if (!stored && handle !== undefined && guessUpAxis(getPointCloudScanSample(handle)) === 'y') {
    stood.set(documentId, { v: 1, up: 'y', rotation: 0, translation: [0, 0, 0] });
  }
  place(documentId, stored ?? stood.get(documentId) ?? null, stored !== null);
}

async function load(scan: ScanEntry, kept?: File): Promise<void> {
  if (!channel) return;
  const { models } = channel;
  const { documentId } = scan;
  scans().setState(documentId, { status: 'loading', percent: 0 });
  try {
    const modelId = await models.addModel(kept ?? await downloadScan(scan, models, (percent) => scans().setState(documentId, { status: 'loading', percent })), { federatedCache: { minSize: Number.MAX_SAFE_INTEGER, maxScanPoints: maxPoints() } });
    if (!modelId) throw new Error(store().error ?? 'not loaded');
    scans().setState(documentId, { status: 'on', modelId });
    begin(documentId, modelId, parseScanPlacement(entryOf(documentId)?.placement ?? scan.placement));
  } catch (err) {
    scans().setState(documentId, { status: 'error', message: err instanceof Error ? err.message : String(err) });
  }
}

/** `kept` = the file is here already (the scan is loaded again). */
function togglePoints(documentId: string, kept?: File): Promise<unknown> {
  const state = scans().states[documentId];
  if (state?.status === 'loading' || scans().align) return scanQueue();
  if (state && 'modelId' in state) {
    store().setModelVisibility(state.modelId, state.status !== 'on');
    return scanQueue();
  }
  const scan = entryOf(documentId);
  if (!scan) return scanQueue();
  scans().setState(documentId, { status: 'loading', percent: 0 });
  return inScanQueue(() => load(scan, kept));
}

/** Switches a scan on or off in the view it has. */
export function toggleScan(documentId: string): Promise<unknown> {
  const scan = entryOf(documentId);
  if (!scan || !channel || scans().align) return scanQueue();
  return scanViewOf(scan, scans().views) === 'surface' ? toggleSurface(scan, channel.models) : togglePoints(documentId);
}

const isOn = (key: string) => scans().states[key]?.status === 'on';

/** The surface or the points of a scan, the other one goes off; it stays loaded, so the way back is immediate. */
export async function showScanAs(documentId: string, view: ScanView): Promise<void> {
  const scan = entryOf(documentId);
  if (!scan || scans().align || (view === 'surface' ? !scan.surface : !hasPoints(scan))) return;
  useAimScans.setState((s) => ({ views: { ...s.views, [documentId]: view } }));
  if (!isOn(scanKey(documentId, view))) await toggleScan(documentId);
  const other = scans().states[scanKey(documentId, view === 'surface' ? 'points' : 'surface')];
  // Only when the new one is there: a failed download leaves the old view, and a click meanwhile wins.
  if (other?.status !== 'on' || !isOn(scanKey(documentId, view)) || scans().views[documentId] !== view) return;
  store().setModelVisibility(other.modelId, false);
}

/** Switched on or off by the host; it waits for the list when it comes before it. */
let wanted: { documentId: string; show: boolean; view: ScanView | null } | null = null;

function showWanted(): void {
  if (!wanted) return;
  const { documentId: id, show, view } = wanted;
  const scan = scans().scans.find((s) => s.documentId === id || s.surface?.documentId === id);
  if (!scan) return;
  wanted = null;
  if (show) return void showScanAs(scan.documentId, view ?? (scan.surface?.documentId === id ? 'surface' : hasPoints(scan) ? 'points' : 'surface'));
  for (const key of [scanKey(scan.documentId, 'surface'), scanKey(scan.documentId, 'points')]) {
    const state = scans().states[key];
    if (state?.status === 'on' && !scans().align) store().setModelVisibility(state.modelId, false);
  }
}

// ── alignment ────────────────────────────────────────────────────────────────────────────────────────────────────

/** `scan` = only the scan, `model` = everything but scans, `both` = the scan with what was visible before. */
function showSide(side: 'scan' | 'model' | 'both', scanModelId: string): void {
  const { models, setModelVisibility } = store();
  before ??= new Map([...models].map(([id, m]) => [id, m.visible]));
  for (const [id, model] of models) {
    const isScan = isScanModel(scans().states, id);
    const visible = side === 'scan' ? id === scanModelId
      : side === 'model' ? !isScan && before.get(id) !== false
        : id === scanModelId || before.get(id) !== false;
    if (model.visible !== visible) setModelVisibility(id, visible);
  }
  requestAnimationFrame(() => store().cameraCallbacks.fitAll?.());
}

const start = (documentId: string, up: ScanUpAxis): ScanAlignment =>
  ({ documentId, up, scan: [], model: [], result: null, lengths: null, problem: null, saving: false });

/** The scan of the alignment was shown as a surface. */
let backToSurface = false;

export async function startAlignment(documentId: string): Promise<void> {
  const scan = entryOf(documentId);
  if (!scan || !hasPoints(scan) || !scans().canEdit || scans().align) return;
  const wasSurface = isOn(scanKey(documentId, 'surface'));
  if (wasSurface) await showScanAs(documentId, 'points');
  else if (!modelIdOf(documentId)) await togglePoints(documentId);
  const modelId = modelIdOf(documentId);
  if (!modelId || scans().align) return;
  backToSurface = wasSurface;
  scans().select(null); scans().setAlign(start(documentId, placed.get(documentId)?.placement?.up ?? 'z'));
  showSide('scan', modelId);
}

/** Back to the first point; the scan stays where it is until the new points are complete. */
export function restartAlignment(): void {
  const align = scans().align;
  const modelId = align && modelIdOf(align.documentId);
  if (!align || !modelId || align.saving) return;
  scans().setAlign(start(align.documentId, align.up));
  showSide('scan', modelId);
}

/** The file has the other vertical axis: turn it upright and start again. */
export function flipUpAxis(): void {
  const align = scans().align;
  if (!align || align.saving) return;
  const up: ScanUpAxis = align.up === 'z' ? 'y' : 'z';
  place(align.documentId, { v: 1, up, rotation: 0, translation: [0, 0, 0] }, false);
  scans().setAlign({ ...align, up });
  restartAlignment();
}

function endAlignment(): void {
  const documentId = scans().align?.documentId;
  scans().setAlign(null);
  const visible = before;
  before = null;
  const { models, setModelVisibility } = store();
  for (const [id, was] of visible ?? []) {
    const model = models.get(id);
    if (model && model.visible !== was) setModelVisibility(id, was);
  }
  if (channel) replaceSurfaces(channel.models);
  if (backToSurface && documentId) void showScanAs(documentId, 'surface');
  backToSurface = false;
}

export function cancelAlignment(): void {
  const align = scans().align;
  if (!align || align.saving) return;
  const stored = parseScanPlacement(entryOf(align.documentId)?.placement);
  place(align.documentId, stored ?? stood.get(align.documentId) ?? null, stored !== null);
  endAlignment();
}

/** The picked points where they are drawn now; scan points only while the scan is shown. */
export function alignmentMarkers(): { side: 'scan' | 'model'; index: number; at: { x: number; y: number; z: number } }[] {
  const align = scans().align;
  const modelId = align && modelIdOf(align.documentId);
  const handle = modelId ? store().models.get(modelId)?.pointCloudHandleId : undefined;
  if (!align || handle === undefined) return [];
  const { matrix, origin, offset } = hostPlacedCloud(handle);
  const showScan = align.scan.length < 2 || align.result !== null;
  return [
    ...(showScan ? align.scan.map((p, index) => ({ side: 'scan' as const, index, at: scanPointOnScene(matrix, origin, p) })) : []),
    ...align.model.map((p, index) => ({ side: 'model' as const, index, at: modelPointOnScene(p, offset) })),
  ];
}

/** A click in 3D while the alignment waits for a point. */
export function pickAlignmentPoint(x: number, y: number): void {
  const align = scans().align;
  const modelId = align && modelIdOf(align.documentId);
  const renderer = getGlobalRenderer();
  const handle = modelId ? store().models.get(modelId)?.pointCloudHandleId : undefined;
  if (!align || align.result || !modelId || !renderer || handle === undefined) return;
  const side = align.scan.length < 2 ? 'scan' : 'model';
  const { hiddenEntities, isolatedEntities } = store();
  const hit = renderer.raycastSceneMagnetic(x, y, { edge: null, meshExpressId: null, lockStrength: 0 }, {
    hiddenIds: hiddenEntities, isolatedIds: isolatedEntities ?? undefined,
    snapOptions: { snapToVertices: true, snapToEdges: true, snapToFaces: true, snapToPointClouds: side === 'scan', screenSnapRadius: side === 'scan' ? 5 : 12 },
  });
  const point = hit.snapTarget?.position ?? hit.intersection?.point;
  const id = hit.snapTarget?.expressId ?? hit.intersection?.expressId;
  const hitModel = point && id !== undefined ? resolveEntityRef(id).modelId : null;
  const ofSide = hitModel !== null && (side === 'scan' ? hitModel === modelId : !isScanModel(scans().states, hitModel));
  if (!point || !ofSide) {
    scans().setAlign({ ...align, problem: 'missed' });
    return;
  }
  const { matrix, origin, offset } = hostPlacedCloud(handle);
  const next: ScanAlignment = side === 'scan'
    ? { ...align, problem: null, scan: [...align.scan, scanPointAt(matrix, origin, point)] }
    : { ...align, problem: null, model: [...align.model, modelPointAt(point, offset)] };
  if (next.model.length < 2) {
    scans().setAlign(next);
    if (side === 'scan' && next.scan.length === 2) showSide('model', modelId);
    return;
  }
  const solved = solveScanPlacement(next.up, [next.scan[0], next.scan[1]], [next.model[0], next.model[1]]);
  if (!solved.ok) {
    // Two points above each other give no direction; the other side stays picked.
    const again = solved.reason === 'moving-pair-degenerate' ? start(align.documentId, align.up) : { ...next, model: [] };
    scans().setAlign({ ...again, problem: 'same-point' });
    if (again.scan.length === 0) showSide('scan', modelId);
    return;
  }
  place(align.documentId, solved.placement);
  scans().setAlign({ ...next, result: solved.placement, lengths: solved.lengths });
  showSide('both', modelId);
}

export function saveAlignment(): void {
  const align = scans().align;
  if (!align?.result || align.saving || !channel) return;
  scans().setAlign({ ...align, saving: true, problem: null });
  channel.post({ source: SOURCE, type: 'SCAN_SAVE', documentId: align.documentId, placement: align.result });
}

function onSaved(data: { documentId?: unknown; ok?: unknown; error?: unknown }): void {
  const align = scans().align;
  if (!align?.saving || data.documentId !== align.documentId) return;
  if (data.ok !== true) {
    scans().setAlign({ ...align, saving: false, problem: 'save', problemText: typeof data.error === 'string' ? data.error : undefined });
    return;
  }
  useAimScans.setState((s) => ({ scans: s.scans.map((x) => (x.documentId === align.documentId ? { ...x, placement: align.result } : x)) }));
  const modelId = modelIdOf(align.documentId);
  if (modelId) before?.set(modelId, true);
  endAlignment();
}

/** `SCANS_LOAD`, `SCAN_SHOW` and `SCAN_SAVED` of the host. */
export function handleScansMessage(data: { type?: unknown; documentId?: unknown; show?: unknown; view?: unknown; ok?: unknown; error?: unknown }, next: Channel): void {
  channel = next;
  watchModels();
  startScanSelect(next.models);
  if (data.type === 'SCAN_SAVED') return onSaved(data);
  if (data.type === 'SCAN_SHOW') {
    const view = data.view === 'surface' || data.view === 'points' ? data.view : null;
    wanted = typeof data.documentId === 'string' ? { documentId: data.documentId, show: data.show !== false, view } : null;
    return showWanted();
  }
  const parsed = parseScansLoad(data);
  if (!parsed) return console.warn('[aim-bridge] SCANS_LOAD: invalid message');
  const { views, states } = scans(); // points somebody looks at stay when a surface was just made
  const looked = parsed.scans.filter((s) => s.surface && !views[s.documentId] && states[s.documentId]);
  useAimScans.setState({ ...parsed, views: { ...views, ...Object.fromEntries(looked.map((s) => [s.documentId, 'points' as const])) } });
  // Another person moved a scan that is on the scene: it moves here too, unless it is just being aligned.
  for (const scan of parsed.scans) {
    const now = placed.get(scan.documentId);
    if (!now || scans().align?.documentId === scan.documentId) continue;
    const placement = parseScanPlacement(scan.placement);
    if (JSON.stringify(placement) !== JSON.stringify(parseScanPlacement(now.placement))) place(scan.documentId, placement);
  }
  if (!scans().align) replaceSurfaces(next.models);
  showWanted();
}

/** The bridge went away: no list, no alignment. Scans on the scene stay ordinary models. */
export function stopScans(): void {
  channel = null; // first: the end of an alignment would load the surface again
  if (scans().align) endAlignment();
  stopWatching?.(); stopWatching = null;
  placed.clear();
  forgetSurfaces(); stopScanSelect();
  wanted = null;
  useAimScans.setState({ scans: [], canEdit: false, states: {}, views: {}, align: null });
}
