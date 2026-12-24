/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * LiDAR scans of the project (AIM D-344): the list from the host, what is switched on, and the running alignment.
 *
 *   host -> viewer  `SCANS_LOAD {scans, canEdit}` after MODELS_LOADED and after a change, `SCAN_SAVED {documentId, ok, error?}`
 *                   `SCAN_SHOW {documentId}` switches one on (a click on it in the register)
 *   viewer -> host  `SCAN_SAVE {documentId, placement}` when the person saves the alignment
 *
 * Only the state and the shape checks are here, because the ribbon reads them at boot; the work (download, 3D, picking)
 * is in `scansRunner.ts`, loaded on the first use.
 */

import { create } from 'zustand';
import type { Point3, ScanPlacement, ScanUpAxis } from './scanPlacement.js';

export interface ScanEntry {
  documentId: string;
  name: string;
  url: string;
  /** File extension: las, laz, e57, ply, pcd, pts or xyz. */
  format: string;
  sizeBytes: number | null;
  /** Name of the storey or building the scan is tied to. */
  place: string | null;
  placement: unknown;
}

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
  align: ScanAlignment | null;
  setState: (documentId: string, state: ScanState | null) => void;
  setAlign: (align: ScanAlignment | null) => void;
}

export const useAimScans = create<ScansState>((set) => ({
  scans: [],
  canEdit: false,
  states: {},
  align: null,
  setState: (documentId, state) => set((s) => {
    const { [documentId]: _old, ...rest } = s.states;
    return { states: state ? { ...rest, [documentId]: state } : rest };
  }),
  setAlign: (align) => set({ align }),
}));

const FORMATS = new Set(['las', 'laz', 'e57', 'ply', 'pcd', 'pts', 'xyz']);
const MAX_SCANS = 500;
const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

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
    }];
  });
  return { scans, canEdit: raw.canEdit === true };
}
