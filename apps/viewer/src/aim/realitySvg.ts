/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The marks of the layer Reality as SVG over a page (AIM D-413), the same signs the drawing agent gets in its picture (AIM etl/agent_reality.py). The
 * viewBox is 1000 wide with the proportion of the page; `unit` is one pixel of the screen in it, so lines and numbers keep their size at every zoom.
 */

import { isClosed } from './realityGeometry.js';
import type { RealityPoint, RealityTool } from './realityLayerStore.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 1000;
export const REALITY_COLOR = '#7a2bbf';
const LINE = 2.5;
const RADIUS = 10;
const FONT = 13;
const TICK = 7;
const HEAD = 14;
/** The width of one arc of a cloud. */
const ARC = 18;

export interface DrawnMark { id: string; n: number | null; kind: RealityTool; points: RealityPoint[]; label: string; selected?: boolean }

function el(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(typeof v === 'number' ? +v.toFixed(2) : v));
  if (text !== undefined) node.textContent = text;
  return node;
}

/** `page` = the size of the page on the screen. */
export function realitySvg(marks: readonly DrawnMark[], page: { width: number; height: number }): SVGElement {
  const wide = page.width > 0 ? page.width : W;
  const H = page.height > 0 ? (W * page.height) / wide : W;
  const unit = W / wide;
  const svg = el('svg', { viewBox: `0 0 ${W} ${+H.toFixed(2)}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  Object.assign(svg.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', overflow: 'visible' });
  for (const m of marks) svg.appendChild(oneMark(m, unit, H));
  return svg;
}

/** Arcs around a box, clockwise, each bulging outwards. */
function cloud(x0: number, y0: number, x1: number, y1: number, wide: number): string {
  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] as const;
  let d = `M${x0.toFixed(2)} ${y0.toFixed(2)}`;
  for (let i = 0; i < 4; i += 1) {
    const [[ax, ay], [bx, by]] = [corners[i]!, corners[i + 1]!];
    const side = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(side / wide));
    const r = (side / n) * 0.55;
    for (let k = 1; k <= n; k += 1) d += `A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(ax + ((bx - ax) * k) / n).toFixed(2)} ${(ay + ((by - ay) * k) / n).toFixed(2)}`;
  }
  return `${d}Z`;
}

function oneMark(m: DrawnMark, unit: number, H: number): SVGElement {
  const g = el('g', { 'data-aim-reality-mark': m.id, 'data-kind': m.kind });
  const pts = m.points.map((p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H }));
  const a = pts[0]!;
  const b = pts.at(-1)!;
  const stroke = { stroke: REALITY_COLOR, 'stroke-width': (m.selected ? 1.8 : 1) * LINE * unit, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const line = (x1: number, y1: number, x2: number, y2: number) => g.appendChild(el('line', { x1, y1, x2, y2, ...stroke }));
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length];
  if (m.kind === 'cross') {
    line(a.x, a.y, b.x, b.y);
    line(a.x, b.y, b.x, a.y);
  } else if (m.kind === 'rect') {
    g.appendChild(el('rect', { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y), fill: 'none', ...stroke }));
  } else if (m.kind === 'ellipse') {
    g.appendChild(el('ellipse', { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, rx: Math.abs(b.x - a.x) / 2, ry: Math.abs(b.y - a.y) / 2, fill: 'none', ...stroke }));
  } else if (m.kind === 'cloud') {
    g.appendChild(el('path', { d: cloud(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), ARC * unit), fill: 'none', ...stroke }));
  } else if (m.kind === 'free') {
    g.appendChild(el('polyline', {
      points: pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '), ...stroke,
      ...(isClosed(m.points) ? { fill: REALITY_COLOR, 'fill-opacity': 0.14 } : { fill: 'none' }),
    }));
  } else {
    line(a.x, a.y, b.x, b.y);
  }
  if (m.kind === 'dim') {
    for (const p of [a, b]) line(p.x - uy * TICK * unit, p.y + ux * TICK * unit, p.x + uy * TICK * unit, p.y - ux * TICK * unit);
  }
  if (m.kind === 'arrow') {
    for (const side of [1, -1]) line(b.x, b.y, b.x - (ux * HEAD + side * uy * HEAD * 0.55) * unit, b.y - (uy * HEAD - side * ux * HEAD * 0.55) * unit);
  }
  const r = RADIUS * unit;
  const first = a.x <= b.x ? a : b;
  const cx = Math.min(Math.max(first.x - 1.6 * r, r), W - r);
  const cy = Math.min(Math.max(first.y, r), H - r);
  if (m.n !== null) {
    const badge = el('g', { 'data-aim-reality-number': m.n });
    // the number can be clicked, the rest of the layer lets the drawing under it work
    Object.assign(badge.style, { pointerEvents: 'auto', cursor: 'pointer' });
    badge.appendChild(el('circle', { cx, cy, r: m.selected ? r * 1.2 : r, fill: REALITY_COLOR }));
    badge.appendChild(el('text', {
      x: cx, y: cy + FONT * 0.35 * unit, 'text-anchor': 'middle', fill: '#fff', 'font-size': FONT * unit, 'font-weight': 700, 'font-family': 'system-ui, sans-serif',
    }, String(m.n)));
    g.appendChild(badge);
  }
  if (m.label) {
    const halo = { fill: REALITY_COLOR, stroke: '#fff', 'stroke-width': 3 * unit, 'paint-order': 'stroke', 'font-size': FONT * unit, 'font-weight': 600, 'font-family': 'system-ui, sans-serif' };
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const box = { x: Math.min(...pts.map((p) => p.x)), y: Math.max(...pts.map((p) => p.y)) };
    // a dimension has its number over the line, an arrow its words over the tail, the others under the shape
    const at = m.kind === 'dim' ? { x: middle.x + uy * 8 * unit, y: middle.y - 8 * unit, 'text-anchor': 'middle' }
      : m.kind === 'arrow' ? { x: a.x <= b.x ? first.x : a.x, y: a.y - (RADIUS + 5) * unit, 'text-anchor': a.x <= b.x ? 'start' : 'end' }
        : { x: box.x, y: Math.min(box.y + (FONT + 5) * unit, H - 2 * unit), 'text-anchor': 'start' };
    g.appendChild(el('text', { ...at, ...halo }, m.label));
  }
  return g;
}
