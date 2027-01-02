/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The 3D | 2D switch (AIM D-477): its pure choices, what a click on the plan hits and how a drag moves it. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Renderer } from '@ifc-lite/renderer';
import { hitSheet, pickFromPlan, sheetInRect } from './plan2dHit.js';
import { cutLook, isShown } from './plan2dPaint.js';
import { calibratedPlan, defaultStorey, planTransform, sameStorey, sheetUp, storeyAt } from './plan2dPick.js';
import { addHighWindows, inBatches, inPlan, isHighWindow, isPlanType, swingDoors, toSheet, type PlanLine, type PlanPolygon, type PlanSheet } from './plan2dSheet.js';
import { panWithPointer } from './planPan.js';

const level = (guid: string, name: string, elevation: number) => ({ guid, name, elevation });
const HOUSE = [level('r', 'Strecha', 6), level('2', '2.NP', 3), level('1', '1.NP', 0), level('s', '1.PP', -3)];
const ALL = { hidden: null, isolated: null };
const rect = (id: number, type: string, x0: number, y0: number, x1: number, y1: number): PlanPolygon =>
  ({ id, type, rings: [[{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]] });

describe('which storey 2D shows', () => {
  it('the one shown last, else the ground floor, else the lowest above zero', () => {
    assert.equal(defaultStorey(HOUSE, '2')?.guid, '2');
    assert.equal(defaultStorey(HOUSE, 'gone')?.guid, '1');
    assert.equal(defaultStorey([level('a', 'Level 2', 3), level('b', 'Level 1', 0), level('c', 'Basement', -3)], null)?.guid, 'b');
    assert.equal(defaultStorey([level('c', 'Basement', -3)], null)?.guid, 'c');
    assert.equal(defaultStorey([], null), null);
  });
  it('the highest floor under a moved cut', () => {
    assert.equal(storeyAt(HOUSE, 4.2)?.guid, '2');
    assert.equal(storeyAt(HOUSE, -5), null);
  });
  it('finds the storey of another model by its height only when it is the same floor', () => {
    assert.equal(sameStorey(HOUSE, 'vzt', 3.1)?.guid, '2');
    assert.equal(sameStorey(HOUSE, 'vzt', 4.5), null);
    assert.equal(sameStorey(HOUSE, 's', 3)?.guid, 's');
  });
});

describe('the calibrated drawing of a storey', () => {
  const drawing = (id: string, storeyGuid: string, storeyZ: number, plane?: unknown) => ({ id, placement: { storeyGuid, storeyZ, plane } });
  it('belongs to it by its id, else by its height; a section never does', () => {
    const list = [drawing('cut', '2', 3, {}), drawing('vzt2', 'v2', 3.1), drawing('p1', '1', 0)];
    assert.equal(calibratedPlan(list, '1', 0)?.id, 'p1');
    assert.equal(calibratedPlan(list, '2', 3)?.id, 'vzt2');
    assert.equal(calibratedPlan([{ id: 'x', placement: null }], '1', 0), null);
  });
  it('takes the floor plan, not a study, and the one turned on before both (check 31 Dec, 20)', () => {
    const at = { storeyGuid: '1', storeyZ: 0 };
    const list = [
      { id: 's01', name: 'S.01 Farebná štúdia', placement: at },
      { id: 'd11', name: 'D.1.1.01 Pôdorys 1NP', placement: at },
      { id: 'g1', name: 'G1', placement: at },
    ];
    assert.equal(calibratedPlan(list, '1', 0)?.id, 'd11');
    assert.equal(calibratedPlan(list, '1', 0, (id) => id === 'g1')?.id, 'g1');
  });
  it('gives the way up: the sheet stands as it is printed', () => {
    assert.deepEqual(sheetUp(undefined), { x: 0, z: -1 });
    assert.deepEqual(sheetUp([0.02, 0, 5, 0, 0.02, 7]), { x: 0, z: -1 });
    // A sheet turned by 90 degrees: its up is east.
    assert.deepEqual(sheetUp([0, 0.02, 5, -0.02, 0, 7]), { x: 1, z: -0 });
    assert.deepEqual(sheetUp([0, 0, 0, 0, 0, 0]), { x: 0, z: -1 });
  });
});

describe('a click on the plan', () => {
  const sheet = { polygons: [rect(1, 'IfcWall', 0, 0, 10, 0.2), rect(2, 'IfcSlab', 0, 0, 10, 10), rect(3, 'IfcWindow', 4, 0.05, 5, 0.15), rect(4, 'IfcColumn', 20, 20, 21, 21)] };
  it('hits the cut wall, before the slab it stands on', () => {
    assert.equal(hitSheet(sheet, { x: 1, y: 0.1 }, 0, ALL), 1);
    assert.equal(hitSheet(sheet, { x: 1, y: 5 }, 0, ALL), 2);
  });
  it('hits the smaller of two cuts, a thin one also from near, and nothing further away', () => {
    assert.equal(hitSheet(sheet, { x: 4.5, y: 0.1 }, 0, ALL), 3);
    assert.equal(hitSheet(sheet, { x: 21.05, y: 20.5 }, 0.1, ALL), 4);
    assert.equal(hitSheet(sheet, { x: 21.5, y: 20.5 }, 0.1, ALL), null);
  });
  it('goes through what is hidden or not isolated', () => {
    assert.equal(hitSheet(sheet, { x: 1, y: 0.1 }, 0, { hidden: new Set([1]), isolated: null }), 2);
    assert.equal(hitSheet(sheet, { x: 1, y: 0.1 }, 0, { hidden: null, isolated: new Set([4]) }), null);
  });
  it('a hole is not the element', () => {
    const ring = { polygons: [{ id: 9, type: 'IfcWall', rings: [...rect(9, '', 0, 0, 10, 10).rings, ...rect(9, '', 1, 1, 9, 9).rings] }] };
    assert.equal(hitSheet(ring, { x: 5, y: 5 }, 0.1, ALL), null);
    assert.equal(hitSheet(ring, { x: 0.5, y: 5 }, 0.1, ALL), 9);
  });
  it('a rectangle takes every cut it touches', () => {
    // 10 px per metre
    const m: [number, number, number, number, number, number] = [10, 0, 0, 10, 0, 0];
    assert.deepEqual(sheetInRect(sheet, m, [50, 1, 30, -5], ALL), [1, 2, 3]);
    assert.deepEqual(sheetInRect(sheet, m, [195, 195, 220, 220], ALL), [4]);
  });
  it('answers for the renderer while 2D is on and leaves it as it was', async () => {
    const pick = async () => ({ expressId: 77 });
    const pickRect = async () => new Set([77]);
    const renderer = { pick, pickRect } as Pick<Renderer, 'pick' | 'pickRect'> as Renderer;
    let on = true;
    const back = pickFromPlan(renderer, () => (on ? { sheet: { ...sheet, lines: [], cutLines: [], high: { frames: [], walls: [] } }, toScreen: [10, 0, 0, 10, 0, 0], cutY: 1.2, labels: [], typeOf: () => undefined } : null));
    assert.deepEqual(await renderer.pick(10, 1), { expressId: 1, worldXYZ: { x: 1, y: 1.2, z: 0.1 } });
    assert.deepEqual(await renderer.pick(150, 150), { expressId: 77 });
    assert.deepEqual([...await renderer.pickRect(195, 195, 220, 220)], [77, 4]);
    on = false;
    assert.deepEqual(await renderer.pick(10, 1), { expressId: 77 });
    back();
    assert.equal(renderer.pick, pick);
    assert.equal(renderer.pickRect, pickRect);
  });
});

describe('the drawing', () => {
  it('takes what the cut touches or stands under it, not spaces and openings', () => {
    const at = (low: number, high: number) => [0, low, 0, 1, high, 1] as const;
    const first = { cutY: 1, floorY: 0, topY: 3 };
    assert.ok(inPlan(at(0, 3), 'IfcWall', first));
    assert.ok(inPlan(at(0, 0.8), 'IfcFurniture', first));
    assert.ok(!inPlan(at(2, 3), 'IfcBeam', first));
    // Outdoor stairs and a terrace lie under the floor, the storey below and foundations are not looked at.
    assert.ok(inPlan(at(-1, -0.3), 'IfcStair', first));
    assert.ok(!inPlan(at(-4, -1.5), 'IfcWall', first));
    assert.ok(!inPlan(at(-1, -0.3), 'IfcFooting', first));
    // The floor leads, not the cut: a higher cut still sees down to it.
    assert.ok(inPlan(at(-1, -0.3), 'IfcStair', { ...first, cutY: 2.4 }));
    assert.ok(isHighWindow(at(1.8, 2.4), 'IfcWindow', first));
    assert.ok(!isHighWindow(at(0.9, 2.4), 'IfcWindow', first));
    assert.ok(!isHighWindow(at(3.9, 5.4), 'IfcWindow', first));
    assert.ok(!isHighWindow(at(1.8, 2.4), 'IfcDoor', first));
    assert.ok(isPlanType('IfcWall') && !isPlanType('IfcSpace') && !isPlanType('IfcOpeningElement'));
  });
  it('keeps edges under the cut and drops the hidden ones and doubled outlines', () => {
    const line = (entityId: number, category: string, visibility = 'visible', openSurfaceCut = false) =>
      ({ entityId, category, visibility, openSurfaceCut, line: { start: { x: 0, y: 0 }, end: { x: 1, y: 0 } } });
    const sheet = toSheet({
      cutPolygons: [{ entityId: 5, ifcType: 'IfcWall', polygon: { outer: [{ x: 0, y: 0 }], holes: [] } }],
      lines: [line(1, 'projection'), line(2, 'cut'), line(3, 'cut', 'visible', true), line(4, 'projection', 'hidden')],
    } as unknown as Parameters<typeof toSheet>[0]);
    assert.ok(sheet.lines.every((l) => !l.kind));
    assert.deepEqual([sheet.polygons.map((p) => p.id), sheet.lines.map((l) => l.id), sheet.cutLines.map((l) => l.id)], [[5], [1], [3]]);
  });
  it('knows a sill from the line where the wall stands', () => {
    const line = (entityId: number, ifcType: string, depth: number, depthEnd?: number) =>
      ({ entityId, ifcType, depth, depthEnd, category: 'projection', visibility: 'visible', line: { start: { x: 0, y: 0 }, end: { x: 1, y: 0 } } });
    const sheet = toSheet({ cutPolygons: [], lines: [line(1, 'IfcWall', 0.1), line(2, 'IfcWall', 1), line(3, 'IfcStair', 0.1), line(4, 'IfcWall', 0.1, 1), line(5, 'IfcCovering', 0.2)] } as unknown as Parameters<typeof toSheet>[0], 0.95);
    assert.deepEqual(sheet.lines.filter((l) => l.kind === 'sill').map((l) => l.id), [1, 5]);
  });
  it('a door with a symbol keeps its body for clicks only, the others keep their edges', () => {
    const edge = (id: number, kind?: PlanLine['kind']): PlanLine => ({ id, a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, ...(kind ? { kind } : {}) });
    const sheet: PlanSheet = { polygons: [rect(1, 'IfcDoor', 0, 0, 1, 0.1), rect(2, 'IfcDoor', 5, 0, 6, 0.1)], lines: [edge(1), edge(2)], cutLines: [], high: { frames: [], walls: [] } };
    swingDoors(sheet, [edge(1, 'symbol')]);
    assert.deepEqual(sheet.polygons.map((p) => p.quiet), [true, undefined]);
    assert.deepEqual(sheet.lines.map((l) => [l.id, l.kind]), [[2, undefined], [1, 'symbol']]);
    assert.equal(hitSheet(sheet, { x: 0.5, y: 0.05 }, 0, ALL), 1);
  });
  it('a window above the cut comes with its sill and the walls beside it, and nothing from further away', () => {
    const empty = (): PlanSheet => ({ polygons: [], lines: [], cutLines: [], high: { frames: [], walls: [] } });
    const sheet = { ...empty(), polygons: [rect(1, 'IfcWall', 0, 0, 10, 0.3)] };
    const frame = rect(0, '', 4, -0.5, 5, 0.8).rings[0];
    const upper = { ...empty(), polygons: [rect(1, 'IfcWall', 0, 0, 4, 0.3), rect(7, 'IfcWindow', 4, 0.1, 5, 0.2)], lines: [
      { id: 1, a: { x: 4, y: 0 }, b: { x: 5, y: 0 } }, { id: 1, a: { x: 0, y: 0 }, b: { x: 5, y: 0 } },
    ] };
    addHighWindows(sheet, upper, [{ id: 7, low: 1.8, high: 2.4, frame }]);
    assert.deepEqual(sheet.polygons.map((p) => p.id), [1, 7]);
    assert.deepEqual(sheet.high.walls.map((p) => p.id), [1]);
    assert.deepEqual(sheet.lines.map((l) => [l.a.x, l.b.x, l.kind]), [[4, 5, 'sill']]);
    assert.equal(hitSheet(sheet, { x: 4.5, y: 0.15 }, 0, ALL), 7);
    // Beside its panes too: the wall is not drawn there. A hidden window gives the wall back.
    assert.equal(hitSheet(sheet, { x: 4.5, y: 0.02 }, 0, ALL), 7);
    assert.equal(hitSheet(sheet, { x: 4.5, y: 0.02 }, 0, { hidden: new Set([7]), isolated: null }), 1);
    assert.equal(hitSheet(sheet, { x: 2, y: 0.15 }, 0, ALL), 1);
  });
  it('is made in batches that never split an element, and stops when a newer one is asked for', async () => {
    const mesh = (expressId: number) => ({ expressId });
    const all = Array.from({ length: 300 }, (_, i) => mesh(Math.floor(i / 7)));
    const source = { async *pass() { yield all; } } as unknown as Parameters<typeof inBatches>[0];
    const sizes: number[] = [];
    const seen = new Set<number>();
    for await (const batch of inBatches(source, () => true, async () => {}).pass('cut' as never)) {
      for (const id of new Set(batch.map((m) => m.expressId))) { assert.ok(!seen.has(id)); seen.add(id); }
      sizes.push(batch.length);
    }
    assert.ok(sizes.length > 1);
    assert.equal(sizes.reduce((a, b) => a + b), 300);
    await assert.rejects(async () => { for await (const _ of inBatches(source, () => false, async () => {}).pass('cut' as never)); }, { name: 'AbortError' });
  });
  it('rests by the time worked, not after every batch: the source gives each duct alone', async () => {
    const source = { async *pass() { for (let i = 0; i < 1000; i++) yield [{ expressId: i }]; } } as unknown as Parameters<typeof inBatches>[0];
    let [clock, rests, batches] = [0, 0, 0];
    const rest = async () => { rests++; clock += 4; };
    for await (const _ of inBatches(source, () => true, rest, () => clock).pass('cut' as never)) { batches++; clock += 1; }
    assert.equal(batches, 1000);
    assert.ok(rests >= 30 && rests <= 45, `${rests} rests in a second of work`);
  });
  it('paints walls dark, slabs grey, and respects hiding and isolation', () => {
    assert.deepEqual(['IfcWallStandardCase', 'IfcColumn', 'IfcSlab', 'IfcDoor'].map(cutLook), ['wall', 'wall', 'slab', 'light']);
    assert.ok(!isShown(1, { hidden: new Set([1]), isolated: null }));
    assert.ok(!isShown(1, { hidden: null, isolated: new Set([2]) }));
    assert.ok(isShown(2, { hidden: new Set([1]), isolated: new Set([2]) }));
  });
  it('lies on the scene: three projected points give the whole transform, none when the view is edge on', () => {
    const project = (x: number, y: number) => ({ x: 100 + 20 * x, y: 50 + 20 * y });
    const m = planTransform({ x: 3, y: 4 }, 10, project(3, 4), project(13, 4), project(3, 14));
    assert.deepEqual(m, [20, 0, 0, 20, 100, 50]);
    assert.equal(planTransform({ x: 0, y: 0 }, 10, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }), null);
  });
});

describe('a drag in 2D', () => {
  it('moves the plan exactly with the pointer, whatever the pan speed of the camera is', () => {
    for (const speed of [0.02, 0.1, 0.3]) {
      const target = { x: 0, y: 0, z: 0 };
      const camera = {
        getTarget: () => ({ ...target }),
        pan: (dx: number, dy: number) => { target.x -= dx * speed; target.z -= dy * speed; return true; },
      };
      const project = (p: { x: number; z: number }) => ({ x: 10 * (p.x - target.x), y: 10 * (p.z - target.z) });
      const before = project({ x: 5, z: 5 });
      panWithPointer(camera, project, 30, -12);
      const after = project({ x: 5, z: 5 });
      assert.ok(Math.abs(after.x - before.x - 30) < 1e-9 && Math.abs(after.y - before.y + 12) < 1e-9, `speed ${speed}`);
    }
  });
});
