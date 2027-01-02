/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * A click on a LiDAR scan selects the scan (AIM D-479, Samuel 2 Jan 2027: a scan over the model could not be clicked to
 * take it off). Loaded with `scansRunner.ts`, never at boot; `referenceSelection.ts` asks `useAimScans.pick` after its
 * own pick. What the scan lies on stays clickable: an element of the model close under the scan is the one selected.
 */

import type { PickOptions, PickResult, Renderer } from '@ifc-lite/renderer';
import { selectPickedGlobalId } from '@/components/viewer/viewport-selection.js';
import { resolveEntityRef, useViewerStore } from '@/store';
import type { BridgeModelsDeps } from './AimBridgeMount.js';
import { isScanShown, scanKey, useAimScans } from './aimScans.js';

type Vec = { x: number; y: number; z: number };

/** Metres an element may lie behind the scan to be the one clicked: a placed scan and its model differ by less. */
export const UNDER_SCAN_M = 0.3;

/** The element lies at the scan or in front of it; `from` and `to` = the camera and its target. */
export function elementUnderScan(scan: Vec, element: Vec, from: Vec, to: Vec): boolean {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const length = Math.hypot(d.x, d.y, d.z) || 1;
  return ((element.x - scan.x) * d.x + (element.y - scan.y) * d.y + (element.z - scan.z) * d.z) / length <= UNDER_SCAN_M;
}

/** The scan whose points or surface the model of `expressId` is. */
function scanOf(expressId: number): string | null {
  const { modelId } = resolveEntityRef(expressId);
  const { scans, states } = useAimScans.getState();
  const isIt = (key: string) => { const s = states[key]; return s?.status === 'on' && s.modelId === modelId; };
  return scans.find(({ documentId: id }) => isIt(scanKey(id, 'points')) || isIt(scanKey(id, 'surface')))?.documentId ?? null;
}

/**
 * `'scan'` = the click took the scan, otherwise what the click selects. `hit` comes from the GPU pick, which looks
 * through surfaces but not through points.
 */
export function pickScan(renderer: Renderer, x: number, y: number, hit: PickResult | null, options: PickOptions): PickResult | null | 'scan' {
  const { scans, states, align, select } = useAimScans.getState();
  if (align || options.isStreaming || !scans.some((s) => isScanShown(s.documentId, states))) {
    select(null);
    return hit;
  }
  const cast = (hiddenIds = options.hiddenIds) => renderer.raycastScene(x, y, { ...options, hiddenIds })?.intersection ?? null;
  /** The model alone: a surface hit first is looked through, piece by piece. */
  const model = () => {
    const hidden = new Set(options.hiddenIds);
    for (let piece = 0; piece < 32; piece++) {
      const next = cast(hidden);
      if (!next || !scanOf(next.expressId)) return next;
      hidden.add(next.expressId);
    }
    return null;
  };
  const ofPoints = hit && scanOf(hit.expressId);
  const front = ofPoints ? null : cast();
  const documentId = ofPoints || (front && scanOf(front.expressId));
  if (!documentId) {
    select(null);
    return hit;
  }
  const at = ofPoints ? hit.worldXYZ : front?.point;
  const under = ofPoints ? model() : hit && { expressId: hit.expressId, point: hit.worldXYZ ?? model()?.point };
  const camera = renderer.getCamera();
  if (at && under?.point && elementUnderScan(at, under.point, camera.getPosition(), camera.getTarget())) {
    select(null);
    return ofPoints ? { expressId: under.expressId } : hit;
  }
  selectPickedGlobalId(null);
  select(documentId);
  return 'scan';
}

let models: BridgeModelsDeps | null = null;
let stop: (() => void) | null = null;

/** Takes a scan off the scene, points and surface; the file in the register stays. Hiding keeps it loaded, this does not. */
export function removeScan(documentId: string): void {
  const { states, align } = useAimScans.getState();
  if (align) return;
  for (const view of ['surface', 'points'] as const) {
    const state = states[scanKey(documentId, view)];
    if (state && 'modelId' in state) models?.removeModel(state.modelId); // the watchers forget its state
    else if (state?.status === 'error') useAimScans.getState().setState(scanKey(documentId, view), null);
  }
}

export function startScanSelect(next: BridgeModelsDeps): void {
  models = next;
  if (stop) return;
  useAimScans.setState({ pick: pickScan });
  // One thing is selected: an element chosen anywhere (the tree, a list, the chat) takes over from the scan.
  const offViewer = useViewerStore.subscribe((s, before) => {
    if (s.selectedEntityId !== null && s.selectedEntityId !== before.selectedEntityId) useAimScans.getState().select(null);
  });
  // Hidden or removed from anywhere: nothing to show the card of.
  const offScans = useAimScans.subscribe((s) => {
    if (s.selected && !isScanShown(s.selected, s.states)) s.select(null);
  });
  stop = () => { offViewer(); offScans(); };
}

export function stopScanSelect(): void {
  stop?.();
  stop = models = null;
  useAimScans.setState({ pick: null, selected: null });
}
