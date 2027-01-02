/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The selection in 2D (AIM D-488): it stands out over a PDF and over the colours of the model. */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PlanPainter, type PlanState } from './plan2dPaint.js';
import type { PlanPolygon, PlanSheet } from './plan2dSheet.js';

class FakePath { at: number[] = []; moveTo(x: number, y: number) { this.at.push(x, y); } lineTo(x: number, y: number) { this.at.push(x, y); } closePath() {} rect() {} }
const own = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
before(() => { Object.defineProperty(globalThis, 'Path2D', { value: FakePath, configurable: true, writable: true }); });
after(() => { if (own) Object.defineProperty(globalThis, 'Path2D', own); else Reflect.deleteProperty(globalThis, 'Path2D'); });

const wall = (id: number, x: number): PlanPolygon => ({ id, type: 'IfcWall', rings: [[{ x, y: 0 }, { x: x + 1, y: 0 }, { x: x + 1, y: 9 }]] });
const sheet: PlanSheet = {
  polygons: [wall(1, 100), wall(2, 200)], lines: [{ id: 3, a: { x: 300, y: 0 }, b: { x: 301, y: 0 } }], cutLines: [], high: { frames: [], walls: [] },
};
type Drawn = { what: 'fill' | 'stroke'; x: number; color: string; alpha: number; px: number };

/** What `draw` puts on a canvas with 10 px per metre; empty paths leave nothing. */
function drawn(draw: (ctx: CanvasRenderingContext2D) => void): Drawn[] {
  const out: Drawn[] = [];
  const note = (what: Drawn['what'], path: FakePath, color: string) => {
    if (path.at.length > 0) out.push({ what, x: path.at[0], color, alpha: ctx.globalAlpha, px: what === 'fill' ? 0 : Math.round(ctx.lineWidth * 10) });
  };
  const ctx = {
    canvas: { width: 10, height: 10 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: '',
    setTransform() {}, clearRect() {}, save() {}, restore() {}, clip() {},
    fill(path: FakePath) { note('fill', path, this.fillStyle); }, stroke(path: FakePath) { note('stroke', path, this.strokeStyle); },
  };
  draw(ctx as unknown as CanvasRenderingContext2D);
  return out;
}
const state = (...selected: number[]): PlanState => ({ hidden: null, isolated: null, ghostExcept: null, selected: new Set(selected), colors: null });
const BLUE = '#2563eb';

describe('the selection in 2D', () => {
  it('over the model it is all there is: a fill to see through and one thick blue outline', () => {
    const marks = drawn((ctx) => new PlanPainter(sheet).mark(ctx, [10, 0, 0, 10, 0, 0], 1, state(1)));
    assert.deepEqual(marks.map((m) => [m.what, m.x, m.color, m.px]), [['fill', 100, BLUE, 0], ['stroke', 100, BLUE, 3]]);
    assert.ok(marks[0].alpha >= 0.3 && marks[0].alpha <= 0.5, 'the drawing stays readable under it');
  });
  it('without a footprint an element is marked by its edges', () => {
    const marks = drawn((ctx) => new PlanPainter(sheet).mark(ctx, [10, 0, 0, 10, 0, 0], 1, state(3)));
    assert.deepEqual(marks.map((m) => [m.x, m.color, m.px]), [[300, BLUE, 3]]);
  });
  it('a floor is marked by its whole footprint, lightly and without its broken edges; a cut wall only by its cut', () => {
    const asked: number[] = [];
    const painter = new PlanPainter(sheet, (id) => { asked.push(id); return [[{ x: 400, y: 0 }, { x: 401, y: 0 }, { x: 401, y: 1 }]]; });
    const marks = drawn((ctx) => painter.mark(ctx, [10, 0, 0, 10, 0, 0], 1, state(1, 3)));
    const fill = marks.filter((m) => m.what === 'fill');
    assert.deepEqual(marks.filter((m) => m.what === 'stroke').map((m) => m.x), [400, 100]);
    assert.deepEqual(asked, [3]);
    assert.deepEqual(fill.map((m) => m.x), [400, 100]);
    assert.ok(fill[0].alpha < fill[1].alpha);
  });
  it('nothing selected or a hidden element leaves the canvas empty', () => {
    assert.deepEqual(drawn((ctx) => new PlanPainter(sheet).mark(ctx, [10, 0, 0, 10, 0, 0], 1, state())), []);
    assert.deepEqual(drawn((ctx) => new PlanPainter(sheet).mark(ctx, [10, 0, 0, 10, 0, 0], 1, { ...state(1), hidden: new Set([1]) })), []);
  });
  it('a selected room is marked although its class is hidden', () => {
    const painter = new PlanPainter(sheet, () => [[{ x: 500, y: 0 }, { x: 501, y: 0 }, { x: 501, y: 1 }]]);
    const marks = (rooms: number[]) => drawn((ctx) => painter.mark(ctx, [10, 0, 0, 10, 0, 0], 1, { ...state(6), hidden: new Set([6]), rooms: new Set(rooms) })).map((m) => m.x);
    assert.deepEqual([marks([6]), marks([])], [[500, 500], []]);
  });
  it('the clean plan fills it fully, over a PDF so that the drawing shows through', () => {
    const fill = (overPdf: boolean) => drawn((ctx) => new PlanPainter(sheet).paint(ctx, [10, 0, 0, 10, 0, 0], 1, state(1), overPdf, [])).find((m) => m.what === 'fill' && m.color === BLUE)!.alpha;
    assert.ok(fill(false) > 0.8);
    assert.ok(fill(true) < 0.5);
  });
});
