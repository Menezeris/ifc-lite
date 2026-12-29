/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Which elements of the model the marks of a change are about (AIM D-462). Pure. A mark is a rectangle on the page; the calibration of the page puts it on
 * the floor of a plan or on the plane of a section, and the elements are ranked by how much of the mark they fill and how much of them it covers. Simulated
 * marks on three real floor plans had the right element first in 358 of 362 cases and always among the first three; sections were not measured.
 */

import { applyAffine, type Affine2x3 } from '@ifc-lite/drawing-underlay';
import { isPickableClass, type EntityBox } from './docEntities.js';
import type { DocLink } from './docLinks.js';
import type { RealityShape, RealityTool } from './realityLayerStore.js';

type Vec = readonly [number, number, number];

/** The part of a `DrawingPlacement` that is needed. */
export interface MarkPlacement {
  affine: Affine2x3;
  pageSize: [number, number];
  storeyZ: number;
  plane?: { origin: Vec; u: Vec; v: Vec };
}

export interface Rect { x0: number; y0: number; x1: number; y1: number }

export interface ElementOption {
  guid: string;
  label: string;
  ifcType: string;
  /** element = under a mark, room and storey = the place of a new thing, picked = added by the person from 3D. */
  kind: 'element' | 'room' | 'storey' | 'picked';
  chosen: boolean;
}

/** A thinner mark (a line along a wall) gets this width, in metres. */
const THIN = 0.1;
/** On the page the same, as a part of it. */
const THIN_PAGE = 0.004;
/** Options offered under one mark. */
const PER_MARK = 3;
const MAX_OPTIONS = 12;
/** An element in the plan reaches into the lower part of the storey, where the plan is cut. */
const BAND: readonly [number, number] = [0.3, 1.5];
/** Big flat elements lie under every mark of a plan; they are offered only when nothing else is there. */
const FLAT = new Set(['IFCSLAB', 'IFCCOVERING', 'IFCROOF', 'IFCFOOTING']);
/** An element this close (m) to the plane of a section is cut by it; the ones behind count less with the distance. */
const CUT = 0.3;

const plain = (ifcType: string) => ifcType.toUpperCase().replace(/STANDARDCASE$/, '');
/** Marks that say what is there now and is different; a line or a dimension draws something new. */
const ABOUT: readonly RealityTool[] = ['cross', 'rect', 'ellipse', 'cloud', 'arrow'];

/** The place a mark is about in % of the page: the tip of an arrow, the box of the others. */
function pageRect({ kind, points }: RealityShape): Rect {
  const of = kind === 'arrow' ? points.slice(-1) : points;
  const [xs, ys] = [of.map((p) => p.x), of.map((p) => p.y)];
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

function thick(r: Rect, least: number): Rect {
  const [w, h] = [Math.max(0, least - (r.x1 - r.x0)) / 2, Math.max(0, least - (r.y1 - r.y0)) / 2];
  return { x0: r.x0 - w, y0: r.y0 - h, x1: r.x1 + w, y1: r.y1 + h };
}

const area = (r: Rect) => (r.x1 - r.x0) * (r.y1 - r.y0);

export function scoreOf(mark: Rect, element: Rect): number {
  const w = Math.min(mark.x1, element.x1) - Math.max(mark.x0, element.x0);
  const h = Math.min(mark.y1, element.y1) - Math.max(mark.y0, element.y0);
  if (w <= 0 || h <= 0) return 0;
  return ((w * h) / area(mark)) * Math.sqrt((w * h) / Math.max(area(element), 1e-9));
}

/** The mark in metres: on the plan x and y of the model, on a section along its cut and up. */
export function markRect(p: MarkPlacement, shape: RealityShape): Rect {
  const r = pageRect(shape);
  const [w, h] = p.pageSize;
  const pts = [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(([x, y]) => applyAffine(p.affine, { x: (x! / 100) * w, y: (1 - y! / 100) * h }));
  const [xs, ys] = [pts.map((q) => q.x), pts.map((q) => q.y)];
  return thick({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, THIN);
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A box of the model on the plane of a section, and how far from the plane it is. */
export function onPlane(plane: NonNullable<MarkPlacement['plane']>, box: EntityBox): { rect: Rect; away: number } {
  const n = cross(plane.u, plane.v);
  const nl = Math.sqrt(dot(n, n));
  const rect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  let [near, far] = [Infinity, -Infinity];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    const d: Vec = [x - plane.origin[0], y - plane.origin[1], z - plane.origin[2]];
    const [s, t, k] = [dot(d, plane.u) / dot(plane.u, plane.u), dot(d, plane.v) / dot(plane.v, plane.v), dot(d, n) / nl];
    rect.x0 = Math.min(rect.x0, s); rect.x1 = Math.max(rect.x1, s);
    rect.y0 = Math.min(rect.y0, t); rect.y1 = Math.max(rect.y1, t);
    near = Math.min(near, k); far = Math.max(far, k);
  }
  return { rect, away: Math.max(0, near, -far) };
}

interface Hit { option: Omit<ElementOption, 'chosen'>; score: number; /** only a label lies there, so it is offered and never chosen */ guess?: boolean }

const optionOf = (b: EntityBox, kind: ElementOption['kind']): Hit['option'] => ({ guid: b.guid, label: b.name || b.guid, ifcType: b.ifcType, kind });

const ranked = (hits: Hit[]) => hits.filter((h) => h.score > 0).sort((a, b) => b.score - a.score || a.option.guid.localeCompare(b.option.guid));

/** The elements of the model under one mark, best first. */
export function rankElements(boxes: readonly EntityBox[], p: MarkPlacement, shape: RealityShape): Hit[] {
  const mark = markRect(p, shape);
  const pick = boxes.filter((b) => b.guid && isPickableClass(b.ifcType));
  if (p.plane) {
    const plane = p.plane;
    return ranked(pick.map((b) => {
      const { rect, away } = onPlane(plane, b);
      return { option: optionOf(b, 'element'), score: scoreOf(mark, thick(rect, 0.01)) / (1 + Math.max(0, away - CUT)) };
    }));
  }
  if (!Number.isFinite(p.storeyZ)) return [];
  const here = ranked(pick.filter((b) => b.min.z < p.storeyZ + BAND[1] && b.max.z > p.storeyZ + BAND[0])
    .map((b) => ({ option: optionOf(b, 'element'), score: scoreOf(mark, thick({ x0: b.min.x, y0: b.min.y, x1: b.max.x, y1: b.max.y }, 0.01)) })));
  const standing = here.filter((h) => !FLAT.has(plain(h.option.ifcType)));
  return standing.length > 0 ? standing : here;
}

/** The smallest room of the storey the middle of a mark is in. */
export function roomAt(boxes: readonly EntityBox[], p: MarkPlacement, shape: RealityShape): Hit['option'] | null {
  if (p.plane) return null;
  const m = markRect(p, shape);
  const [x, y] = [(m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2];
  const size = (b: EntityBox) => (b.max.x - b.min.x) * (b.max.y - b.min.y);
  const room = boxes.filter((b) => b.guid && b.ifcType.toUpperCase() === 'IFCSPACE' && b.min.z < p.storeyZ + BAND[1] && b.max.z > p.storeyZ + BAND[0]
    && x >= b.min.x && x <= b.max.x && y >= b.min.y && y <= b.max.y).sort((a, b) => size(a) - size(b))[0];
  return room ? optionOf(room, 'room') : null;
}

/** Without the model in the scene: the outlines and labels of elements the platform sent with the drawing (AIM D-130, D-412). */
export function rankLinks(links: readonly DocLink[], shape: RealityShape): Hit[] {
  const r = pageRect(shape);
  const mark = thick({ x0: r.x0 / 100, y0: r.y0 / 100, x1: r.x1 / 100, y1: r.y1 / 100 }, THIN_PAGE);
  return ranked(links.filter((l) => l.status === 'unique' && l.targets.length === 1).map((l) => {
    const t = l.targets[0]!;
    const label = t.name && t.name !== t.ref ? `${t.ref} ${t.name}` : t.ref;
    return { option: { guid: t.guid, label, ifcType: '', kind: 'element' as const }, guess: true, score: scoreOf(mark, { x0: l.x, y0: l.y, x1: l.x + l.w, y1: l.y + l.h }) };
  }));
}

/**
 * The list for the person: the best element of every mark that says something is different is chosen, the others are offered. When marks only add
 * something new, their room (or the storey) is chosen, because a new thing has no element yet.
 */
export function optionsOf(marks: readonly RealityShape[], find: (m: RealityShape) => { hits: Hit[]; room: Hit['option'] | null }, storey: Hit['option'] | null): ElementOption[] {
  const out = new Map<string, ElementOption>();
  const add = (o: Hit['option'], chosen: boolean) => {
    const was = out.get(o.guid);
    if (was) was.chosen ||= chosen;
    else out.set(o.guid, { ...o, chosen });
  };
  const found = marks.map((m) => ({ about: ABOUT.includes(m.kind), ...find(m) }));
  const says = found.filter((f) => f.about && f.hits.length > 0);
  for (const f of says) add(f.hits[0]!.option, !f.hits[0]!.guess);
  const fresh = says.length === 0;
  for (const f of found) if (f.room) add(f.room, fresh);
  if (storey) add(storey, fresh && ![...out.values()].some((o) => o.chosen));
  for (const f of found) for (const h of f.hits.slice(0, PER_MARK)) add(h.option, false);
  const all = [...out.values()];
  return [...all.filter((o) => o.chosen), ...all.filter((o) => !o.chosen)].slice(0, MAX_OPTIONS);
}
