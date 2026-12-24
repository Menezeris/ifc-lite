/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
/**
 * AIM opens a drawing at a place of it (D-321 step 2, `DOCUMENT_OPEN.digitize`): the room there is chosen and shown close,
 * with its handles, or the walls around it are opened for editing.
 */

import { setPage, useAimDigitize, type DigitizeState } from './aimDigitize.js';
import { placedCandidate, type DigitizeCandidate, type Pt } from './digitizePlan.js';
import { useAimDocRegionStore, type DocRegion } from './docRegion.js';
import { openSheetWalls } from './sheetWalls.js';

export interface SheetPlace {
  /** A point of the page (points, y up); without one the drawing opens whole. */
  at: Pt | null;
  edit: 'room' | 'walls' | null;
}

const READY_MS = 30_000;
/** What is shown around a room, a share of its size, and the least, a share of the page. */
const AROUND = 0.6;
const LEAST = 0.12;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** From an untrusted message; null when it asks for nothing. */
export function parseSheetPlace(raw: unknown): SheetPlace | null {
  if (!raw || typeof raw !== 'object') return null;
  const { at, edit } = raw as { at?: unknown; edit?: unknown };
  const point: Pt | null = Array.isArray(at) && at.length === 2 && finite(at[0]) && finite(at[1]) ? [at[0], at[1]] : null;
  const what = edit === 'room' || edit === 'walls' ? edit : null;
  return point || what ? { at: point, edit: what } : null;
}

export function ringHolds(ring: readonly Pt[], [x, y]: Pt): boolean {
  let hit = false;
  ring.forEach(([x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) hit = !hit;
  });
  return hit;
}

export interface RoomThere {
  ring: Pt[];
  /** What is chosen on the drawing: the open proposal, else the room of the model. */
  pick: { selected: string } | { selectedNode: string };
}

export function roomThere(st: Pick<DigitizeState, 'layers'>, page: number, at: Pt): RoomThere | null {
  const holds = (outline: Pt[] | Pt | undefined): outline is Pt[] => Array.isArray(outline?.[0]) && ringHolds(outline as Pt[], at);
  const cand = st.layers?.candidates
    .filter((c) => c.kind === 'room' && c.page === page && c.state === 'proposed')
    .map((c): DigitizeCandidate => placedCandidate(c, st.layers?.nodes ?? []))
    .find((c) => holds(c.outline_pt));
  if (cand) return { ring: cand.outline_pt as Pt[], pick: { selected: cand.id } };
  const node = st.layers?.nodes.find((n) => n.object_type === 'space' && n.plan.page === page && holds(n.plan.outline_pt));
  return node ? { ring: node.plan.outline_pt!, pick: { selectedNode: node.id } } : null;
}

/** The part of the page around points of it, as shares of the page from its upper left corner. */
export function regionAround(points: readonly Pt[], [w, h]: Pt): DocRegion {
  const span = (from: number, to: number) => {
    const size = Math.min(1, Math.max(LEAST, (to - from) * (1 + 2 * AROUND)));
    return { from: Math.min(1 - size, Math.max(0, (from + to) / 2 - size / 2)), size };
  };
  const x = span(Math.min(...points.map((p) => p[0])) / w, Math.max(...points.map((p) => p[0])) / w);
  const y = span(1 - Math.max(...points.map((p) => p[1])) / h, 1 - Math.min(...points.map((p) => p[1])) / h);
  return { x: x.from, y: y.from, w: x.size, h: y.size };
}

/** The drawing with its rooms read and its page measured; null when it takes too long or another one came in front. */
function sheetReady(documentId: string, page: number): Promise<DigitizeState | null> {
  const ready = (st: DigitizeState) => st.activeDoc === documentId && !!st.layers && !!st.pageSizes[page];
  return new Promise((resolve) => {
    if (ready(useAimDigitize.getState())) return resolve(useAimDigitize.getState());
    const end = (st: DigitizeState | null) => {
      clearTimeout(timer);
      stop();
      resolve(st);
    };
    const timer = setTimeout(() => end(null), READY_MS);
    const stop = useAimDigitize.subscribe((st) => {
      if (ready(st)) end(st);
    });
  });
}

let asked = 0;

export async function openSheetPlace(documentId: string, { at, edit }: SheetPlace, page = 1): Promise<void> {
  asked += 1;
  const mine = asked;
  const st = await sheetReady(documentId, page);
  if (!st || mine !== asked) return;
  if (at) {
    const room = roomThere(st, page, at);
    setPage(page);
    if (edit !== 'walls') useAimDigitize.setState({ tool: 'select', draft: null, selected: null, selectedNode: null, ...room?.pick });
    useAimDocRegionStore.getState().requestRegion(documentId, regionAround(room?.ring ?? [at], st.pageSizes[page]), page);
  }
  if (edit === 'walls') openSheetWalls(documentId, at ?? undefined);
}
