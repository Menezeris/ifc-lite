/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The surface of a scan on the scene (AIM D-479): one more model, beside the points of the same scan. The points are
 * moved by a matrix of the renderer; a surface is an ordinary mesh with its place in the vertices, so a new place means
 * reading the kept file again (a second or two, no download).
 */

import type { CoordinateInfo } from '@ifc-lite/geometry';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { sharedRenderFrame } from '@/lib/render-frame/sharedRenderFrame';
import { useViewerStore } from '@/store';
import type { BridgeModelsDeps } from './AimBridgeMount.js';
import { scanKey, useAimScans, type ScanEntry } from './aimScans.js';
import { downloadScan, inScanQueue, scanQueue } from './scanFiles.js';
import { parseScanPlacement } from './scanPlacement.js';

const scans = () => useAimScans.getState();
const store = () => useViewerStore.getState();
const keyOf = (documentId: string) => scanKey(documentId, 'surface');
const stateOf = (documentId: string) => scans().states[keyOf(documentId)];
const entryOf = (documentId: string) => scans().scans.find((s) => s.documentId === documentId);
const frameNow = (): CoordinateInfo | null => sharedRenderFrame(store().models.values(), store().geometryResult);

/** Where each surface on the scene was put; a surface nobody aligned follows the frame of the models. */
const drawn = new Map<string, string>();
/** The downloaded files of the surfaces, for as long as they are on the scene. */
const files = new Map<string, File>();

function placeOf(documentId: string): string {
  const placement = parseScanPlacement(entryOf(documentId)?.placement);
  return placement ? JSON.stringify([placement.up, placement.rotation, placement.translation]) : `far ${JSON.stringify(totalYupOffset(frameNow()))}`;
}

async function load(scan: ScanEntry, models: BridgeModelsDeps): Promise<void> {
  const { documentId, surface } = scan;
  if (!surface) return;
  const key = keyOf(documentId);
  scans().setState(key, { status: 'loading', percent: 0 });
  try {
    const file = files.get(documentId) ?? await downloadScan({ ...surface, format: 'glb' }, models, (percent) => scans().setState(key, { status: 'loading', percent }));
    const placement = parseScanPlacement(entryOf(documentId)?.placement ?? scan.placement);
    let place = '';
    const modelId = await models.addModel(file, { federatedCache: {
      minSize: Number.MAX_SAFE_INTEGER,
      prepareGlb: async (buffer, decode, isStale) => {
        const { prepareScanSurface } = await import('./scanSurface.js');
        place = placeOf(documentId);
        return prepareScanSurface(buffer, decode, isStale, { placement, aligned: placement !== null, frame: frameNow(), own: surface.frame });
      },
    } });
    if (!modelId) throw new Error(store().error ?? 'not loaded');
    files.set(documentId, file);
    drawn.set(documentId, place);
    scans().setState(key, { status: 'on', modelId });
  } catch (err) {
    scans().setState(key, { status: 'error', message: err instanceof Error ? err.message : String(err) });
  }
}

export function toggleSurface(scan: ScanEntry, models: BridgeModelsDeps): Promise<unknown> {
  const state = stateOf(scan.documentId);
  if (state?.status === 'loading') return scanQueue();
  if (state && 'modelId' in state) {
    store().setModelVisibility(state.modelId, state.status !== 'on');
    return scanQueue();
  }
  scans().setState(keyOf(scan.documentId), { status: 'loading', percent: 0 });
  return inScanQueue(() => load(scan, models));
}

/** After a new placement, or a new frame under a surface nobody aligned: the visible ones are put where they belong. */
export function replaceSurfaces(models: BridgeModelsDeps): void {
  for (const [documentId, place] of [...drawn]) {
    const state = stateOf(documentId), scan = entryOf(documentId);
    if (!scan?.surface || !state || !('modelId' in state) || placeOf(documentId) === place) continue;
    drawn.delete(documentId);
    models.removeModel(state.modelId);
    scans().setState(keyOf(documentId), null);
    // A hidden one waits for the next switch-on; its file is here.
    if (state.status === 'on') void toggleSurface(scan, models);
  }
}

/** Follows the federation: a removed surface is off, one hidden elsewhere is off in the menu. */
export function followSurfaces(): void {
  for (const documentId of [...drawn.keys()]) {
    const state = stateOf(documentId);
    if (!state || !('modelId' in state)) continue;
    const model = store().models.get(state.modelId);
    if (!model) {
      drawn.delete(documentId);
      files.delete(documentId);
      scans().setState(keyOf(documentId), null);
    } else if ((model.visible ? 'on' : 'off') !== state.status) {
      scans().setState(keyOf(documentId), { status: model.visible ? 'on' : 'off', modelId: state.modelId });
    }
  }
}

export function forgetSurfaces(): void {
  drawn.clear();
  files.clear();
}
