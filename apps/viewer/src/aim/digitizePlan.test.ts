/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  confidenceBand, fromPercent, pageBoxOf, nextCandidate, nodeOfGuid, parseLayers, placedCandidate, reviewOrder, ringPoints, toPercent,
  type DigitizeCandidate, type PageBox,
} from './digitizePlan.js';

const BOX: PageBox = [0, 0, 1000, 500];
const cand = (id: string, over: Partial<DigitizeCandidate> = {}): DigitizeCandidate => ({
  id, page: 1, kind: 'element', outline_pt: [100, 100], label: null, long_name: null, ifc_type: null,
  confidence: 0.9, state: 'proposed', ...over,
});

describe('Digitalizácia vo vieweri (AIM D-292 F1)', () => {
  it('strana so stredom v 0 (OCB) sa meria od ľavého dolného rohu ako v sheet jobe (Samuel 22 Dec)', () => {
    const box = pageBoxOf([-1630.02, -841.86, 1630.02, 841.86]);
    assert.deepEqual(box.map((v) => Math.round(v * 100) / 100), [0, 0, 3260.04, 1683.72]);
    // the room in the lower left quarter stays there, not half a page to the right and up
    const p = toPercent(box, [815, 421]);
    assert.ok(Math.abs(p.x - 25) < 0.1 && Math.abs(p.y - 75) < 0.1);
    assert.deepEqual(pageBoxOf([0, 0, 595, 842]), [0, 0, 595, 842]);
  });

  it('bod PDF (vľavo dole) na percentá strany (vľavo hore)', () => {
    assert.deepEqual(toPercent(BOX, [0, 500]), { x: 0, y: 0 });
    assert.deepEqual(toPercent(BOX, [500, 125]), { x: 50, y: 75 });
    assert.deepEqual(toPercent([10, 20, 110, 70], [60, 45]), { x: 50, y: 50 });
    assert.deepEqual(toPercent([0, 0, 0, 0], [1, 1]), { x: 0, y: 0 });
    assert.equal(ringPoints(BOX, [[0, 0], [1000, 0], [1000, 500]]), '0,100 100,100 100,0');
  });

  it('poradie kontroly: najnižšia istota prvá, potom zhora zľava; len navrhnuté na strane', () => {
    const order = reviewOrder([
      cand('high', { confidence: 0.95 }),
      cand('low-bottom', { confidence: 0.3, outline_pt: [10, 10] }),
      cand('low-top', { confidence: 0.3, outline_pt: [10, 400] }),
      cand('done', { confidence: 0.1, state: 'confirmed' }),
      cand('other-page', { confidence: 0.1, page: 2 }),
    ], 1);
    assert.deepEqual(order.map((c) => c.id), ['low-top', 'low-bottom', 'high']);
  });

  it('Tab ide dokola, bez výberu na prvý', () => {
    const order = [cand('a'), cand('b'), cand('c')];
    assert.equal(nextCandidate(order, null), 'a');
    assert.equal(nextCandidate(order, 'c'), 'a');
    assert.equal(nextCandidate(order, 'a', -1), 'c');
    assert.equal(nextCandidate([], 'a'), null);
  });

  it('pásmo istoty', () => {
    assert.equal(confidenceBand(0.2), 'low');
    assert.equal(confidenceBand(0.6), 'medium');
    assert.equal(confidenceBand(0.8), 'high');
    assert.equal(confidenceBand(null), 'high');
  });

  it('vrstvy od hosta: zlé položky vypadnú', () => {
    const layers = parseLayers({
      candidates: [cand('ok'), { id: 'x', page: 1, kind: 'door', outline_pt: [1, 1] }, { id: 'y', page: 1, kind: 'room', outline_pt: [[1, 'a']] }],
      nodes: [{ id: 'n', object_type: 'space', plan: { page: 1, outline_pt: [[0, 0], [1, 0], [1, 1]] } }, { id: 'm' }],
      findings: [{ code: 'area_mismatch', ids: ['n'] }, { code: 1 }],
    });
    assert.deepEqual(layers.candidates.map((c) => c.id), ['ok']);
    assert.deepEqual(layers.nodes.map((n) => n.id), ['n']);
    assert.equal(layers.findings.length, 1);
    assert.deepEqual(parseLayers(null), { candidates: [], nodes: [], findings: [] });
  });

  it('klik späť na bod PDF, posun rohu, uzol podľa GlobalId (F2)', () => {
    assert.deepEqual(fromPercent(BOX, 50, 75), [500, 125]);
    assert.deepEqual(fromPercent([10, 20, 110, 70], 50, 50), [60, 45]);
    const nodes = [{ id: 'n', object_type: 'space' as const, name: null, ifc_guid: 'G1', plan: { page: 1 } }];
    assert.equal(nodeOfGuid(nodes, 'G1')?.id, 'n');
    assert.equal(nodeOfGuid(nodes, 'G2'), null);
    assert.equal(nodeOfGuid(nodes, null), null);
  });

  it('draws a proposal where a person moved it in the model (AIM D-321)', () => {
    const nodes = [{ id: 'n', object_type: 'asset' as const, name: null, plan: { page: 1, at_pt: [7, 8] as [number, number] } }];
    assert.deepEqual(placedCandidate(cand('a', { node_id: 'n' }), nodes).outline_pt, [7, 8]);
    assert.deepEqual(placedCandidate(cand('b'), nodes).outline_pt, [100, 100]);
  });
});
