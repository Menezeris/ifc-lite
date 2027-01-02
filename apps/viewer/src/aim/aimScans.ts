/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * LiDAR scans of the project (AIM D-345): the list from the host, what is switched on, and the running alignment.
 *
 *   host -> viewer  `SCANS_LOAD {scans, canEdit}` after MODELS_LOADED and after a change, `SCAN_SAVED {documentId, ok, error?}`
 *                   `SCAN_SHOW {documentId, show?, view?}` switches one on (a click on it in the register, the chat); `view` =
 *                   `surface` or `points`, `documentId` = the scan or the document of its surface (D-479)
 *   viewer -> host  `SCAN_SAVE {documentId, placement}` when the person saves the alignment
 *
 * Only the state and the shape checks are here, because the ribbon reads them at boot; the work (download, 3D, picking)
 * is in `scansRunner.ts`, loaded on the first use.
 */

import type { PickOptions, PickResult, Renderer } from '@ifc-lite/renderer';
import { create } from 'zustand';
import type { Point3, ScanPlacement, ScanUpAxis } from './scanPlacement.js';

export interface ScanEntry {
  documentId: string;
  name: string;
  url: string;
  /** File extension: las, laz, e57, ply, pcd, pts or xyz; glb = a surface without points. */
  format: string;
  sizeBytes: number | null;
  /** Name of the storey or building the scan is tied to. */
  place: string | null;
  placement: unknown;
  /** The coloured surface of the same scan (a GLB of the phone app), AIM D-479. */
  surface: ScanSurface | null;
  /** The platform makes the surface from the points now, or it could not (D-482). */
  surfaceProgress: 'making' | 'failed' | null;
}

export interface ScanSurface {
  documentId: string; name: string; url: string; sizeBytes: number | null;
  /** Made by the platform from the points (D-482): it lies in the axes of the scan, less `origin`, not upright as a GLB of a phone. */
  frame: SurfaceFrame | null;
}
export interface SurfaceFrame { origin: Point3; up: ScanUpAxis }

/** What of a scan is shown. */
export type ScanView = 'surface' | 'points';

export const hasPoints = (scan: ScanEntry): boolean => scan.format !== 'glb';

/** The view of a scan: the one the person chose, else the nicer one. */
export function scanViewOf(scan: ScanEntry, views: Record<string, ScanView>): ScanView {
  if (!scan.surface) return 'points';
  return hasPoints(scan) ? views[scan.documentId] ?? 'surface' : 'surface';
}

/** Key of `states`: the points and the surface of a scan are two models of the scene. */
export const scanKey = (documentId: string, view: ScanView): string => (view === 'surface' ? `${documentId}#surface` : documentId);

export type ScanState =
  | { status: 'loading'; percent: number }
  | { status: 'on' | 'off'; modelId: string }
  | { status: 'error'; message: string };

/** The running alignment: two points of the scan, then the same two of the model. */
export interface ScanAlignment {
  documentId: string;
  up: ScanUpAxis;
  scan: Point3[];
  model: Point3[];
  result: ScanPlacement | null;
  lengths: { scan: number; model: number } | null;
  problem: 'same-point' | 'missed' | 'save' | null;
  problemText?: string;
  saving: boolean;
}

interface ScansState {
  scans: ScanEntry[];
  canEdit: boolean;
  states: Record<string, ScanState>;
  views: Record<string, ScanView>;
  align: ScanAlignment | null;
  /** The scan a click selected (`scanSelect.ts`). */
  selected: string | null;
  /** Does a click belong to a scan; null until there are scans. */
  pick: ((renderer: Renderer, x: number, y: number, hit: PickResult | null, options: PickOptions) => PickResult | null | 'scan') | null;
  setState: (key: string, state: ScanState | null) => void;
  setAlign: (align: ScanAlignment | null) => void;
  select: (documentId: string | null) => void;
}

export const useAimScans = create<ScansState>((set) => ({
  scans: [],
  canEdit: false,
  states: {},
  views: {},
  align: null,
  selected: null,
  pick: null,
  setState: (key, state) => set((s) => {
    const { [key]: _old, ...rest } = s.states;
    return { states: state ? { ...rest, [key]: state } : rest };
  }),
  setAlign: (align) => set({ align }),
  select: (selected) => set((s) => (s.selected === selected ? s : { selected })),
}));

/** Points or surface of the scan are seen now. */
export const isScanShown = (documentId: string, states: Record<string, ScanState>): boolean =>
  states[documentId]?.status === 'on' || states[`${documentId}#surface`]?.status === 'on';

/** Points or surface are on the scene, seen or hidden, or on their way there. */
export const isScanLoaded = (documentId: string, states: Record<string, ScanState>): boolean =>
  documentId in states || `${documentId}#surface` in states;

/** For the chat (`get_viewer_state.scans`, D-479): what there is, what is shown and what it can be switched to. */
export function describeScans({ scans, states, views, selected }: Pick<ScansState, 'scans' | 'states' | 'views'> & { selected?: string | null }) {
  return scans.map((scan) => {
    const view = scanViewOf(scan, views);
    const state = states[scanKey(scan.documentId, view)];
    return {
      document_id: scan.documentId, name: scan.name, place: scan.place,
      status: state?.status ?? 'off', view,
      views: [...(scan.surface ? ['surface'] : []), ...(hasPoints(scan) ? ['points'] : [])],
      aligned: scan.placement !== null,
      ...(selected === scan.documentId ? { selected: true } : {}),
      ...(scan.surfaceProgress ? { surface: scan.surfaceProgress } : {}),
      ...(state?.status === 'error' ? { error: state.message } : {}),
    };
  });
}

/** Points and surfaces of scans; everything else on the scene is a model. */
export const isScanModel = (states: Record<string, ScanState>, modelId: string): boolean =>
  Object.values(states).some((state) => 'modelId' in state && state.modelId === modelId);

const FORMATS = new Set(['las', 'laz', 'e57', 'ply', 'pcd', 'pts', 'xyz', 'glb']);
const MAX_SCANS = 500;
const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function parseFrame(raw: unknown): SurfaceFrame | null {
  const { origin, up } = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(origin) || origin.length !== 3 || !origin.every(Number.isFinite)) return null;
  return { origin: [origin[0], origin[1], origin[2]], up: up === 'y' ? 'y' : 'z' };
}

function parseSurface(raw: unknown): ScanSurface | null {
  const s = (raw ?? {}) as Record<string, unknown>;
  if (!str(s.documentId) || !str(s.name) || !str(s.url)) return null;
  return { documentId: s.documentId, name: s.name, url: s.url, sizeBytes: typeof s.sizeBytes === 'number' ? s.sizeBytes : null, frame: parseFrame(s.frame) };
}

/** The list of a `SCANS_LOAD`; an entry of a wrong shape is left out, a message of a wrong shape gives null. */
export function parseScansLoad(data: unknown): { scans: ScanEntry[]; canEdit: boolean } | null {
  const raw = data as { scans?: unknown; canEdit?: unknown };
  if (!Array.isArray(raw.scans)) return null;
  const scans = raw.scans.slice(0, MAX_SCANS).flatMap((item: unknown): ScanEntry[] => {
    const s = (item ?? {}) as Record<string, unknown>;
    if (!str(s.documentId) || !str(s.name) || !str(s.url) || !str(s.format) || !FORMATS.has(s.format)) return [];
    return [{
      documentId: s.documentId, name: s.name, url: s.url, format: s.format,
      sizeBytes: typeof s.sizeBytes === 'number' ? s.sizeBytes : null,
      place: str(s.place) ? s.place : null,
      placement: s.placement ?? null,
      surface: parseSurface(s.format === 'glb' ? s : s.surface),
      surfaceProgress: s.surfaceProgress === 'making' || s.surfaceProgress === 'failed' ? s.surfaceProgress : null,
    }];
  });
  return { scans, canEdit: raw.canEdit === true };
}
