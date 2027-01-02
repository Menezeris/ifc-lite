/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Doors and high windows of the clean plan (AIM D-488), drawn as an architect draws them and not as the cut alone
 * would show them: a door with its leaf and arc where the model states how it opens, a window above the cut in its
 * opening with the sill under it. A door that does not state it keeps its own body: the drawing never invents a swing.
 */

import { generateFloorPlan, makeEntityKey, type PlanOpeningInfo } from '@ifc-lite/drawing-2d';
import type { MeshData } from '@ifc-lite/geometry';
import { RelationshipType } from '@ifc-lite/data';
import { extractAllEntityAttributes, type IfcDataStore } from '@ifc-lite/parser';
import type { PlanLine, PlanPoint } from './plan2dSheet.js';

/** Scene box: lowest and highest x, y, z. */
export type Box = readonly [number, number, number, number, number, number];

export const isDoor = (ifcType: string | undefined): boolean => /^ifcdoor/i.test(ifcType ?? '');
export const isWindow = (ifcType: string | undefined): boolean => /^ifcwindow/i.test(ifcType ?? '');
/** What a window stands in: a wall and the insulation or cladding on it. */
export const isWallLike = (ifcType: string | undefined): boolean => /^ifc(wall|covering)/i.test(ifcType ?? '');

// --- doors ---

const operations = new WeakMap<IfcDataStore, Map<number, string | null>>();

function statedOperation(store: IfcDataStore, id: number): string | null {
  const value = extractAllEntityAttributes(store, id).find((a) => a.name === 'OperationType')?.value;
  return typeof value === 'string' && !/^\.?(NOTDEFINED|USERDEFINED)?\.?$/i.test(value) ? value : null;
}

/** The engine draws a folding leaf as separate strokes, which reads as a dashed line: such a door keeps its own body. */
const IN_PIECES = /FOLDING/i;

/** `OperationType` of a door, its own or its type's; null = the model does not say how it opens. */
export function doorOperation(store: IfcDataStore, doorId: number): string | null {
  let known = operations.get(store);
  if (!known) operations.set(store, (known = new Map()));
  let op = known.get(doorId);
  if (op === undefined) {
    op = statedOperation(store, doorId);
    for (const typeId of op ? [] : store.relationships.getRelated(doorId, RelationshipType.DefinesByType, 'inverse')) op ??= statedOperation(store, typeId);
    known.set(doorId, op);
  }
  return op;
}

/** Leaf and arc of every door that states its operation, as lines of the plan. */
export async function doorSymbols(doors: readonly MeshData[], cutY: number, operationOf: (id: number) => string | null): Promise<PlanLine[]> {
  const openings = new Map<ReturnType<typeof makeEntityKey>, PlanOpeningInfo>();
  const drawn = doors.filter((m) => {
    // Without its placement the side a door opens to is a guess.
    const stated = m.localToWorld?.length === 16 ? operationOf(m.expressId) : null;
    const op = stated && !IN_PIECES.test(stated) ? stated : null;
    if (op) openings.set(makeEntityKey(m.modelIndex ?? 0, m.expressId), { operationType: op });
    return op !== null;
  });
  if (drawn.length === 0) return [];
  const drawing = await generateFloorPlan(drawn, cutY, {
    openingSymbols: true, openings, useGPU: false, includeProjection: false, includeEdges: false, includeHiddenLines: false, mergeLines: false,
  });
  return (drawing.planSymbols ?? []).flatMap((s) => s.lines.map((l) => ({ id: s.entityId, a: l.start, b: l.end, kind: 'symbol' as const })));
}

/** The smallest convex ring around points; null when they enclose nothing. */
export function hull(points: readonly PlanPoint[]): PlanPoint[] | null {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (from: readonly PlanPoint[]) => {
    const out: PlanPoint[] = [];
    for (const p of from) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-9) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const ring = [...half(sorted), ...half(sorted.reverse())];
  return ring.length > 2 ? ring : null;
}

/** Where a click means a door: over its body between the jambs and inside the swing of its leaf. */
export function doorZones(doors: readonly MeshData[], symbols: readonly PlanLine[]): { id: number; ring: PlanPoint[] }[] {
  const points = new Map<number, PlanPoint[]>();
  for (const { expressId, positions: p, origin } of doors) {
    const body = points.get(expressId) ?? [];
    for (let i = 0; i + 2 < p.length; i += 3) body.push({ x: p[i] + (origin?.[0] ?? 0), y: p[i + 2] + (origin?.[2] ?? 0) });
    points.set(expressId, body);
  }
  const swings = new Map<number, PlanPoint[]>();
  for (const { id, a, b } of symbols) swings.set(id, [...swings.get(id) ?? [], a, b]);
  return [...points, ...swings].flatMap(([id, at]) => { const ring = hull(at); return ring ? [{ id, ring }] : []; });
}

// --- windows above the cut ---

/** A window above the cut: where its opening is in the plan and between which heights. */
export interface HighWindow { id: number; low: number; high: number; frame: PlanPoint[] }

/** The jambs beside the window belong to its picture. */
const JAMB_M = 0.05;
/** From the window to the faces of a thick wall. */
const WALL_M = 0.6;
/** A window leaning more than this over its plan is in the roof, not in a wall. */
const MAX_LEAN_M = 0.5;

/** The opening of one window seen from above, turned as the window is; null for a window in a roof. */
export function highWindow(parts: readonly MeshData[]): HighWindow | null {
  const m = parts[0]?.localToWorld;
  const long = m ? Math.hypot(m[0], m[8]) : 0;
  let along: PlanPoint | null = m && long > 0.5 ? { x: m[0] / long, y: m[8] / long } : null;
  if (!along) {
    const [x, z] = [extent(parts, 1, 0), extent(parts, 0, 1)];
    along = x[1] - x[0] >= z[1] - z[0] ? { x: 1, y: 0 } : { x: 0, y: 1 };
  }
  const [s0, s1] = extent(parts, along.x, along.y);
  const [t0, t1] = extent(parts, -along.y, along.x);
  let [low, high] = [Infinity, -Infinity];
  for (const p of parts) {
    const o = p.origin?.[1] ?? 0;
    for (let i = 1; i < p.positions.length; i += 3) { low = Math.min(low, p.positions[i] + o); high = Math.max(high, p.positions[i] + o); }
  }
  if (!(high > low) || t1 - t0 > MAX_LEAN_M) return null;
  const at = (s: number, t: number): PlanPoint => ({ x: s * along.x - t * along.y, y: s * along.y + t * along.x });
  const [a, b, c, d] = [s0 - JAMB_M, s1 + JAMB_M, t0 - WALL_M, t1 + WALL_M];
  return { id: parts[0].expressId, low, high, frame: [at(a, c), at(b, c), at(b, d), at(a, d)] };
}

function extent(parts: readonly MeshData[], dx: number, dz: number): [number, number] {
  let [low, high] = [Infinity, -Infinity];
  for (const { positions: p, origin } of parts) {
    const o = (origin?.[0] ?? 0) * dx + (origin?.[2] ?? 0) * dz;
    for (let i = 0; i + 2 < p.length; i += 3) {
      const v = p[i] * dx + p[i + 2] * dz + o;
      if (v < low) low = v;
      if (v > high) high = v;
    }
  }
  return [low, high];
}

/** The fewest heights that cut every high window through its glass: windows at one height share one cut. */
export function windowCuts(windows: readonly HighWindow[]): { y: number; windows: HighWindow[] }[] {
  const cuts: { from: number; to: number; windows: HighWindow[] }[] = [];
  for (const w of [...windows].sort((a, b) => a.high - b.high)) {
    const edge = Math.min(0.15, (w.high - w.low) / 4);
    const [from, to] = [w.low + edge, w.high - edge];
    const last = cuts.at(-1);
    if (last && from < last.to) {
      last.from = Math.max(last.from, from);
      last.windows.push(w);
    } else cuts.push({ from, to, windows: [w] });
  }
  return cuts.map((c) => ({ y: (c.from + c.to) / 2, windows: c.windows }));
}

/** Is the point inside the (convex) frame, its edge included? */
export function inFrame(frame: readonly PlanPoint[], p: PlanPoint): boolean {
  return frame.every((a, i) => {
    const b = frame[(i + 1) % frame.length];
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= -1e-3;
  });
}

/** Does the scene box lie over the frame, seen from above? */
export function overFrame(box: Box, frame: readonly PlanPoint[]): boolean {
  const [xs, ys] = [frame.map((p) => p.x), frame.map((p) => p.y)];
  return box[0] <= Math.max(...xs) && box[3] >= Math.min(...xs) && box[2] <= Math.max(...ys) && box[5] >= Math.min(...ys);
}
