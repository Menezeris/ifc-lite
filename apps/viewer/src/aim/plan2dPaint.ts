/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Paints the clean floor plan (AIM D-477) on a 2D canvas over the scene. Every line is solid (Samuel 1 Jan): what is cut
 * is thick, what is seen under the cut is thinner and still dark enough to read, sills included. Light elements
 * (doors, windows, furniture), dark walls and columns, the selection in blue, room names. What is hidden, isolated or
 * dimmed in the model is so here, and a colour given to an element (Lens, a comparison) fills its cut.
 */

import type { PlanLine, PlanPoint, PlanPolygon, PlanSheet } from './plan2dSheet.js';
import { isWallLike } from './plan2dOpenings.js';
import type { PlanToScreen } from './plan2dPick.js';

/** The element state of one frame, by global id; the same sets the renderer gets. */
export interface PlanState {
  hidden: ReadonlySet<number> | null;
  /** Only these are shown; null = no isolation. */
  isolated: ReadonlySet<number> | null;
  /** Everything else is dimmed; null = nothing is. */
  ghostExcept: ReadonlySet<number> | null;
  selected: ReadonlySet<number>;
  /** Selected rooms of this plan: their class is hidden as a rule, their mark is not. */
  rooms?: ReadonlySet<number>;
  colors: ReadonlyMap<number, readonly [number, number, number, number]> | null;
}

export interface RoomLabel {
  id: number;
  at: { x: number; y: number };
  /** The room's extent in plan metres: the text shows only where it fits across. */
  size: { x: number; y: number };
  number: string;
  name: string;
}

/** One written line of a room's name on screen, in CSS px: a click on it means the room. */
export interface LabelBox { id: number; x0: number; y0: number; x1: number; y1: number }
const LABEL_PAD_PX = 3;
const LABEL_HALF_PX = 8;

const WALL = '#374151';
const WALL_EDGE = '#111827';
const SLAB = '#d1d5db';
const EDGE = '#4b5563';
const LIGHT_EDGE = '#374151';
const SILL = '#1f2937';
/** Line widths in CSS px. */
const CUT_PX = 1.75;
const LIGHT_CUT_PX = 1.25;
const SILL_PX = 1.1;
const EDGE_PX = 0.8;
const SELECTED = '#2563eb';
const SELECTED_PX = 3;
const SELECTED_FILL = 0.85;
/** Fill of the selection where a PDF or the model shows through it. */
const SELECTED_SEE = 0.4;
/** Fill of an element under the cut: what stands on it stays readable. */
const SELECTED_UNDER = 0.2;
/** With more selected than this only their edges are marked. */
const MAX_FOOTPRINTS = 300;
const DIMMED = 0.18;

export type CutLook = 'wall' | 'slab' | 'light';
/** Load-bearing and dividing matter is dark, flat matter cut on a slope is grey, the rest stays paper white. */
export function cutLook(ifcType: string): CutLook {
  const t = ifcType.toLowerCase();
  if (/^ifc(wall|column|beam|member|footing|pile|chimney)/.test(t)) return 'wall';
  return /^ifc(slab|stair|ramp|roof|covering|buildingelementproxy)/.test(t) ? 'slab' : 'light';
}

export const isShown = (id: number, s: Pick<PlanState, 'hidden' | 'isolated'>): boolean =>
  !s.hidden?.has(id) && (s.isolated === null || s.isolated.has(id));

/** `framed` = gives way to what stands at a high window inside the window's frame. */
interface Surface { id: number; look: CutLook; path: Path2D; quiet: boolean; framed: boolean }
interface LinePaths { strong: Path2D; dimmed: Path2D }

const trace = (path: Path2D, line: PlanLine) => { path.moveTo(line.a.x, line.a.y); path.lineTo(line.b.x, line.b.y); };

const ringPath = (path: Path2D, ring: readonly { x: number; y: number }[]) => {
  ring.forEach((pt, i) => (i === 0 ? path.moveTo(pt.x, pt.y) : path.lineTo(pt.x, pt.y)));
  path.closePath();
};
/** Further than any building: the outer edge of "everywhere but the frames". */
const FAR_M = 1e5;

/** A sheet turned into canvas paths; the edges are gathered again only when visibility changes. */
export class PlanPainter {
  private readonly surfaces: Surface[];
  private readonly upper: Surface[];
  /** Inside of all the frames of high windows and the outside of each; null without one. */
  private readonly frames: { inside: Path2D; outside: Path2D[] } | null = null;
  private edges: { state: PlanState; under: LinePaths; over: LinePaths; openings: LinePaths; cut: LinePaths } | null = null;

  /** `footprint` = outline of an element that is not cut, for the selection. */
  constructor(private readonly sheet: PlanSheet, private readonly footprint: (id: number) => PlanPoint[][] = () => []) {
    const surface = (p: PlanPolygon): Surface => {
      const path = new Path2D();
      for (const ring of p.rings) ringPath(path, ring);
      return { id: p.id, look: cutLook(p.type), path, quiet: p.quiet === true, framed: isWallLike(p.type) };
    };
    this.surfaces = sheet.polygons.map(surface);
    this.upper = sheet.high.walls.map(surface);
    if (sheet.high.frames.length > 0) {
      this.frames = { inside: new Path2D(), outside: [] };
      for (const { ring: frame } of sheet.high.frames) {
        const outside = new Path2D();
        outside.rect(-FAR_M, -FAR_M, 2 * FAR_M, 2 * FAR_M);
        ringPath(outside, frame);
        ringPath(this.frames.inside, frame);
        this.frames.outside.push(outside);
      }
    }
  }

  private lines(state: PlanState) {
    const was = this.edges?.state;
    if (this.edges && was && was.hidden === state.hidden && was.isolated === state.isolated && was.ghostExcept === state.ghostExcept) return this.edges;
    const gather = (lines: readonly PlanLine[]): LinePaths => {
      const paths = { strong: new Path2D(), dimmed: new Path2D() };
      for (const line of lines) {
        if (isShown(line.id, state)) trace(state.ghostExcept && !state.ghostExcept.has(line.id) ? paths.dimmed : paths.strong, line);
      }
      return paths;
    };
    this.edges = { state, under: gather(this.sheet.lines.filter((l) => !l.kind)), over: gather(this.sheet.lines.filter((l) => l.kind && l.kind !== 'opening')), openings: gather(this.sheet.lines.filter((l) => l.kind === 'opening')), cut: gather(this.sheet.cutLines) };
    return this.edges;
  }

  /** `toScreen` is in CSS px, `ratio` = canvas px per CSS px. `overPdf` = the drawing underneath stays readable. */
  paint(ctx: CanvasRenderingContext2D, toScreen: PlanToScreen, ratio: number, state: PlanState, overPdf: boolean, labels: readonly RoomLabel[]): LabelBox[] {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(...(toScreen.map((n) => n * ratio) as PlanToScreen));
    const scale = Math.sqrt(Math.abs(toScreen[0] * toScreen[3] - toScreen[1] * toScreen[2]));
    const px = (n: number) => n / scale;
    ctx.lineJoin = 'round';
    const { under, over, openings, cut } = this.lines(state);
    const stroke = (path: Path2D, color: string, width: number, alpha = 1) => {
      ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = px(width); ctx.stroke(path);
    };
    const base = overPdf ? 0.45 : 1;
    stroke(under.dimmed, EDGE, EDGE_PX, DIMMED);
    stroke(under.strong, EDGE, EDGE_PX, base);
    stroke(openings.dimmed, SILL, SILL_PX, DIMMED);
    stroke(openings.strong, SILL, SILL_PX, base);
    const shown = this.surfaces.filter((s) => isShown(s.id, state));
    const surface = (s: Surface) => {
      const dim = state.ghostExcept !== null && !state.ghostExcept.has(s.id) ? DIMMED : 1;
      const given = state.colors?.get(s.id);
      if (s.quiet && !given) return;
      ctx.globalAlpha = base * dim;
      ctx.fillStyle = given ? `rgb(${given.slice(0, 3).map((c) => Math.round(c * 255)).join(' ')})` : s.look === 'wall' ? WALL : s.look === 'slab' ? SLAB : '#ffffff';
      if (!overPdf || given || s.look === 'wall') ctx.fill(s.path, 'evenodd');
      stroke(s.path, s.look === 'wall' ? WALL_EDGE : LIGHT_EDGE, s.look === 'wall' ? CUT_PX : LIGHT_CUT_PX, dim);
    };
    const layer = (list: readonly Surface[], clips: readonly Path2D[]) => {
      ctx.save();
      for (const clip of clips) ctx.clip(clip, 'evenodd');
      for (const s of list) surface(s);
      ctx.restore();
    };
    const wall = (s: Surface) => s.look === 'wall';
    layer(shown.filter((s) => !wall(s) && !s.framed), []);
    layer(shown.filter((s) => !wall(s) && s.framed), this.frames?.outside ?? []);
    layer(shown.filter(wall), this.frames?.outside ?? []);
    if (this.frames) {
      const upper = this.upper.filter((s) => isShown(s.id, state));
      ctx.save();
      ctx.clip(this.frames.inside, 'nonzero');
      for (const s of [...upper.filter((x) => !wall(x)), ...upper.filter(wall)]) surface(s);
      ctx.restore();
    }
    stroke(cut.dimmed, WALL_EDGE, CUT_PX, DIMMED);
    stroke(cut.strong, WALL_EDGE, CUT_PX);
    stroke(over.dimmed, SILL, SILL_PX, DIMMED);
    stroke(over.strong, SILL, SILL_PX, base);
    this.selection(ctx, scale, state, overPdf);
    const boxes = overPdf ? [] : roomLabels(ctx, toScreen, ratio, labels);
    ctx.globalAlpha = 1;
    return boxes;
  }

  /**
   * Only the selection, over whatever is on screen: the colours of the model and its PDF. The renderer's own highlight
   * lies under the PDF there and cannot be seen.
   */
  mark(ctx: CanvasRenderingContext2D, toScreen: PlanToScreen, ratio: number, state: PlanState): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(...(toScreen.map((n) => n * ratio) as PlanToScreen));
    ctx.lineJoin = 'round';
    this.selection(ctx, Math.sqrt(Math.abs(toScreen[0] * toScreen[3] - toScreen[1] * toScreen[2])), state, true);
    ctx.globalAlpha = 1;
  }

  /**
   * `see` = something has to stay readable under the fill. Every selected element gets one closed outline: a wall its cut
   * parts, anything else its whole footprint; only what has neither is marked by its edges.
   */
  private selection(ctx: CanvasRenderingContext2D, scale: number, state: PlanState, see: boolean): void {
    if (state.selected.size === 0) return;
    const picked = (id: number) => state.selected.has(id) && (isShown(id, state) || state.rooms?.has(id) === true);
    const surfaces = this.surfaces.filter((s) => picked(s.id));
    const closed = new Set(surfaces.map((s) => s.id));
    const whole = new Set(state.selected);
    for (const s of surfaces) if (s.framed || s.look === 'wall') whole.delete(s.id);
    const under = new Path2D();
    if (whole.size <= MAX_FOOTPRINTS) for (const id of whole) {
      const rings = picked(id) ? this.footprint(id) : [];
      for (const ring of rings) ringPath(under, ring);
      if (rings.length > 0) closed.add(id);
    }
    const edges = new Path2D();
    for (const line of this.sheet.lines) if (picked(line.id) && line.kind !== 'opening' && (line.kind === 'symbol' || !closed.has(line.id))) trace(edges, line);
    for (const line of this.sheet.cutLines) if (picked(line.id) && !closed.has(line.id)) trace(edges, line);
    const each = (draw: (path: Path2D) => void) => {
      for (const s of surfaces) {
        ctx.save();
        // A selected wall leaves the high window in it free, as when it is drawn.
        for (const clip of s.framed || s.look === 'wall' ? this.frames?.outside ?? [] : []) ctx.clip(clip, 'evenodd');
        draw(s.path);
        ctx.restore();
      }
    };
    ctx.fillStyle = SELECTED;
    ctx.globalAlpha = SELECTED_UNDER;
    ctx.fill(under, 'nonzero');
    ctx.globalAlpha = see ? SELECTED_SEE : SELECTED_FILL;
    each((path) => ctx.fill(path, 'evenodd'));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = SELECTED;
    ctx.lineWidth = SELECTED_PX / scale;
    ctx.stroke(under);
    ctx.stroke(edges);
    each((path) => ctx.stroke(path));
  }
}

function roomLabels(
  ctx: CanvasRenderingContext2D, m: PlanToScreen, ratio: number, labels: readonly RoomLabel[],
): LabelBox[] {
  const boxes: LabelBox[] = [];
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  for (const room of labels) {
    const x = m[0] * room.at.x + m[2] * room.at.y + m[4];
    const y = m[1] * room.at.x + m[3] * room.at.y + m[5];
    // Across the screen, also when the plan is turned.
    const width = Math.min(Math.abs(m[0]) * room.size.x + Math.abs(m[2]) * room.size.y, Math.hypot(m[0], m[1]) * Math.max(room.size.x, room.size.y));
    if (x < 0 || y < 0 || x > ctx.canvas.width / ratio || y > ctx.canvas.height / ratio) continue;
    const write = (text: string, dy: number, font: string, color: string): boolean => {
      ctx.font = font;
      if (!text || ctx.measureText(text).width > width - 4) return false;
      ctx.fillStyle = color;
      ctx.strokeText(text, x, y + dy);
      ctx.fillText(text, x, y + dy);
      const half = ctx.measureText(text).width / 2 + LABEL_PAD_PX;
      boxes.push({ id: room.id, x0: x - half, y0: y + dy - LABEL_HALF_PX, x1: x + half, y1: y + dy + LABEL_HALF_PX });
      return true;
    };
    const both = room.number && room.name && width > 60;
    const wrote = write(room.number || room.name, both ? -7 : 0, '600 12px system-ui, sans-serif', '#111827');
    if (wrote && both) write(room.name, 7, '11px system-ui, sans-serif', '#4b5563');
  }
  return boxes;
}
