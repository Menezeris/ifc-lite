/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Setup of the digitization in the viewer (AIM D-303, steps 1 and 2): the storeys and the coordinate system of the
 * light IFC built from drawings. The values live in the AIM project, not in the file: they are read from the host and
 * saved through it (`PASSPORT_REQUEST` storeys, storey_update, georeference, georeference_save), then AIM builds the
 * work-in-progress model again. Only a model that AIM labels PASSPORT asks for them; a storey can be edited when AIM
 * says so (a storey of a delivered model cannot).
 */

import { create } from 'zustand';
import { request } from './aimDigitize.js';

export interface SetupStorey {
  id: string;
  ifc_guid: string | null;
  name: string;
  elevation: number | null;
  height: number | null;
  editable: boolean;
  drawings: number;
  rooms: number;
  elements: number;
}

/** What a change of a storey does (the answer of `storey_update`, also with dry_run). */
export interface StoreyImpact {
  heights: { name: string; before: number | null; after: number | null }[];
  drawings: number;
  rooms: number;
  elements: number;
  changed: boolean;
}

export interface GeorefValues {
  crs: string;
  vertical_datum: string | null;
  orthogonal_height: number | null;
  eastings: number | null;
  northings: number | null;
  rotation_deg: number;
}

export type GeorefOrigin = 'stored' | 'drawing' | 'none';

export interface GeorefState extends GeorefValues {
  origin: GeorefOrigin;
  supported: string[];
}

interface SetupStore {
  storeys: ReadonlyMap<string, SetupStorey>;
  loaded: 'no' | 'loading' | 'yes' | 'failed';
}

export const usePassportSetup = create<SetupStore>()(() => ({ storeys: new Map(), loaded: 'no' }));

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const count = (v: unknown): number => num(v) ?? 0;

export function parseStoreys(raw: unknown): Map<string, SetupStorey> {
  const list = isObj(raw) && Array.isArray(raw.storeys) ? raw.storeys : [];
  const out = new Map<string, SetupStorey>();
  for (const s of list) {
    if (!isObj(s)) continue;
    const id = str(s.id);
    const guid = str(s.ifc_guid);
    if (!id || !guid) continue;
    out.set(guid, {
      id, ifc_guid: guid, name: str(s.name) ?? '', elevation: num(s.elevation), height: num(s.height),
      editable: s.editable === true, drawings: count(s.drawings), rooms: count(s.rooms), elements: count(s.elements),
    });
  }
  return out;
}

export function parseImpact(raw: unknown): StoreyImpact {
  const r = isObj(raw) ? raw : {};
  const heights = Array.isArray(r.heights) ? r.heights.filter(isObj) : [];
  return {
    heights: heights.map((h) => ({ name: str(h.name) ?? '', before: num(h.before), after: num(h.after) })),
    drawings: count(r.drawings), rooms: count(r.rooms), elements: count(r.elements), changed: r.changed === true,
  };
}

const degrees = (abscissa: number, ordinate: number): number =>
  Math.round((Math.atan2(ordinate, abscissa) * 180) / Math.PI * 1e6) / 1e6;

/** The values to show first: the stored ones, else what the drawings print in their title block. */
export function parseGeoref(raw: unknown): GeorefState {
  const r = isObj(raw) ? raw : {};
  const supported = Array.isArray(r.supported) ? r.supported.filter((s): s is string => typeof s === 'string') : [];
  const stored = isObj(r.stored) ? r.stored : null;
  if (stored) {
    return {
      origin: 'stored', supported,
      crs: str(stored.crs) ?? '', vertical_datum: str(stored.vertical_datum), orthogonal_height: num(stored.orthogonal_height),
      eastings: num(stored.eastings), northings: num(stored.northings),
      rotation_deg: degrees(num(stored.x_axis_abscissa) ?? 1, num(stored.x_axis_ordinate) ?? 0),
    };
  }
  const p = isObj(r.proposal) ? r.proposal : null;
  const at = p && isObj(p.position) ? p.position : null;
  return {
    origin: p ? 'drawing' : 'none', supported,
    crs: str(p?.crs) ?? '', vertical_datum: str(p?.vertical_datum), orthogonal_height: num(p?.orthogonal_height),
    eastings: num(at?.eastings), northings: num(at?.northings), rotation_deg: num(at?.rotation_deg) ?? 0,
  };
}

/** Why the values cannot be saved yet, or null. A position is both coordinates or none (it may come later). */
export function georefProblem(v: GeorefValues): 'crs' | 'height' | 'position' | null {
  if (!v.crs) return 'crs';
  if (v.orthogonal_height === null) return 'height';
  return (v.eastings === null) !== (v.northings === null) ? 'position' : null;
}

/** Body of `georeference_save`; the rotation goes only with a position, it means nothing without one. */
export function georefBody(v: GeorefValues): Record<string, unknown> {
  const placed = v.eastings !== null && v.northings !== null;
  return {
    crs: v.crs,
    ...(v.vertical_datum ? { vertical_datum: v.vertical_datum } : {}),
    orthogonal_height: v.orthogonal_height,
    ...(placed ? { eastings: v.eastings, northings: v.northings, rotation_deg: v.rotation_deg } : {}),
    source: 'manual',
  };
}

/** The storeys of the project; `force` after a change. A reader or an older host leaves the tree as it is. */
export async function loadStoreys(force = false): Promise<void> {
  const { loaded } = usePassportSetup.getState();
  if (!force && loaded !== 'no') return;
  usePassportSetup.setState({ loaded: 'loading' });
  try {
    usePassportSetup.setState({ storeys: parseStoreys(await request('storeys', {})), loaded: 'yes' });
  } catch (err) {
    console.warn('[aim setup] storeys failed', err);
    usePassportSetup.setState({ loaded: 'failed' });
  }
}

export async function loadGeoref(): Promise<GeorefState> {
  return parseGeoref(await request('georeference', {}));
}

/** AIM builds the work-in-progress model at most once a minute; ask now and once more after that gap. */
const REBUILD_ASKS_MS = [0, 65_000];
let asks: ReturnType<typeof setTimeout>[] = [];

export function cancelRebuildAsks(): void {
  for (const t of asks) clearTimeout(t);
  asks = [];
}

export function askRebuild(): void {
  cancelRebuildAsks();
  asks = REBUILD_ASKS_MS.map((ms) => setTimeout(() => {
    request('wip', {}).catch((err) => console.warn('[aim setup] model build not asked', err));
  }, ms));
}

export async function saveGeoref(v: GeorefValues): Promise<GeorefState> {
  const saved = parseGeoref(await request('georeference_save', { georeference: georefBody(v) }));
  askRebuild();
  return saved;
}

/** `dryRun` = only what would change. */
export async function changeStorey(guid: string, elevation: number, dryRun: boolean): Promise<StoreyImpact> {
  const impact = parseImpact(await request('storey_update', { storey_guid: guid, change: { elevation }, dry_run: dryRun }));
  if (!dryRun) {
    await loadStoreys(true);
    askRebuild();
  }
  return impact;
}
