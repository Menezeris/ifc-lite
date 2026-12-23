/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  describeUnderlays, isUnderlaysViewWire, planUnderlaySet, restoreUnderlays, snapshotUnderlays, underlayIn3d, underlayOn,
  type CalibratedDrawing,
} from './underlaysPlan.js';

const drawing = (id: string, storey: string, over: Partial<CalibratedDrawing['placement']> = {}): CalibratedDrawing => ({
  id, name: `ASR ${storey}`,
  placement: { visible: true, opacity: 0.7, page: 1, storeyGuid: `G-${storey}`, storeyZ: 0, discipline: 'ARCH', calibratedAt: '2026-10-01T10:00:00Z', ...over },
});
const D1 = drawing('d1', '1NP');
const D2 = drawing('d2', '2NP', { storeyZ: 3.2, page: 2 });
const D3 = drawing('d3', '3NP', { visible: false });

describe('jednotlivé podklady v 3D (AIM #323)', () => {
  it('prepis zapne podklad vypnutý v kalibrácii a zmení priehľadnosť; store ostane nedotknutý', () => {
    const p = { visible: false, opacity: 0.7, affine: [1, 0, 0, 0, 1, 0] };
    const out = underlayIn3d(p, { visible: true, opacity: 0.3 }, false);
    assert.deepEqual([out.visible, out.opacity], [true, 0.3]);
    assert.deepEqual(out.affine, p.affine);
    assert.equal(p.visible, false);
  });

  it('globálne vypnutie v 3D prebije prepis podkladu', () => {
    assert.equal(underlayIn3d({ visible: true, opacity: 1 }, { visible: true }, true).visible, false);
  });

  it('bez prepisu a skrytia vráti ten istý objekt (renderer nič neprepočíta)', () => {
    const p = { visible: false, opacity: 0.5 };
    assert.equal(underlayIn3d(p, undefined, false), p);
    assert.equal(underlayIn3d(p, {}, false), p);
  });

  it('štart: uložené visible podklad v 3D nezapne, kým ho nezapne prepis (nič sa nerasterizuje)', () => {
    const p = { visible: true, opacity: 0.5 };
    assert.equal(underlayIn3d(p, undefined, false).visible, false);
    assert.equal(underlayIn3d(p, { opacity: 0.2 }, false).visible, false);
    assert.equal(underlayIn3d(p, { visible: true }, false).visible, true);
    assert.equal(underlayOn(undefined), false);
  });

  it('zamknutý pôdorys kreslí len podklad svojho podlažia (uložené visible alebo prepis)', () => {
    const at = (storeyGuid: string, visible = true) => ({ visible, opacity: 0.5, storeyGuid });
    assert.equal(underlayIn3d(at('G-1NP'), undefined, true, 'G-1NP').visible, true);
    assert.equal(underlayIn3d(at('G-2NP'), undefined, true, 'G-1NP').visible, false);
    assert.equal(underlayIn3d(at('G-1NP', false), undefined, true, 'G-1NP').visible, false);
    assert.equal(underlayIn3d(at('G-1NP'), { visible: false }, true, 'G-1NP').visible, false);
    assert.equal(underlayIn3d(at('G-1NP'), undefined, true, null).visible, false);
  });

  it('planUnderlaySet zlúči položku s doterajším prepisom, iné podklady nemení', () => {
    const { overrides, unknown } = planUnderlaySet([D1, D2], { d2: { opacity: 0.2 } }, [{ document_id: 'd2', visible: true }], false);
    assert.deepEqual(overrides, { d2: { opacity: 0.2, visible: true } });
    assert.deepEqual(unknown, []);
  });

  it('only vypne v 3D všetky ostatné kalibrované podklady', () => {
    const { overrides } = planUnderlaySet([D1, D2, D3], {}, [{ document_id: 'd2', visible: true }], true);
    assert.deepEqual(overrides, { d1: { visible: false }, d2: { visible: true }, d3: { visible: false } });
  });

  it('neznámy alebo nekalibrovaný podklad ide do unknown a nič nezapíše', () => {
    const { overrides, unknown } = planUnderlaySet([D1], {}, [{ document_id: 'x9', visible: true }], false);
    assert.deepEqual(overrides, {});
    assert.deepEqual(unknown, ['x9']);
  });

  it('describeUnderlays: účinný stav v 3D, uložené hodnoty a príznak prepisu', () => {
    const [a, b, c] = describeUnderlays([D1, D2, D3], { d2: { visible: false, opacity: 0.4 } });
    // Bez prepisu je podklad v 3D vypnutý (štart), aj keď je v kalibrácii uložený ako viditeľný.
    assert.deepEqual([a.visible, a.opacity, a.overridden, a.saved], [false, 0.7, true, { visible: true, opacity: 0.7 }]);
    assert.deepEqual([c.visible, c.overridden], [false, false]);
    assert.deepEqual([b.document_id, b.page, b.storey_guid, b.storey_z], ['d2', 2, 'G-2NP', 3.2]);
    assert.deepEqual([b.visible, b.opacity, b.overridden, b.saved.visible], [false, 0.4, true, true]);
  });
});

describe('hárok s rezom a ďalším pôdorysom (AIM 23 Dec)', () => {
  const P = { version: 1 as const, storeyGuid: 'G', storeyZ: 13.4, page: 1, pageSize: [100, 100] as [number, number], affine: [1, 0, 0, 0, 1, 0] as [number, number, number, number, number, number], calibration: [], opacity: 1, visible: true, discipline: null, calibratedAt: null };
  const sheet = [
    { id: 'doc', name: '4NP', placement: P },
    { id: 'doc#1', documentId: 'doc', name: '4NP (1)', placement: { ...P, storeyZ: 17.6 } },
    { id: 'doc#2', documentId: 'doc', name: '4NP (2)', placement: { ...P, storeyZ: 0 } },
  ];
  it('zapnutie dokumentu zapne len hlavný pôdorys, vypnutie a priehľadnosť platia pre všetky', () => {
    const on = planUnderlaySet(sheet, {}, [{ document_id: 'doc', visible: true, opacity: 0.5 }], false).overrides;
    assert.equal(underlayOn(on.doc), true);
    assert.equal(underlayOn(on['doc#1']), false);
    assert.equal(underlayOn(on['doc#2']), false);
    assert.equal(on['doc#2'].opacity, 0.5);
    const section = planUnderlaySet(sheet, on, [{ document_id: 'doc#2', visible: true }], false).overrides;
    assert.equal(underlayOn(section['doc#2']), true);
    const off = planUnderlaySet(sheet, section, [{ document_id: 'doc', visible: false }], false).overrides;
    assert.deepEqual(['doc', 'doc#1', 'doc#2'].map((id) => underlayOn(off[id])), [false, false, false]);
  });
});

describe('podklady v uloženom pohľade (AIM #325)', () => {
  it('snímka nesie prepínač 3D a účinný stav každého kalibrovaného podkladu', () => {
    const w = snapshotUnderlays([D1, D2, D3], { d1: { visible: false }, d2: { visible: true, opacity: 0.5 } }, true);
    assert.deepEqual(w, {
      show: true,
      items: [
        { document_id: 'd1', visible: false, opacity: 0.7 },
        { document_id: 'd2', visible: true, opacity: 0.5 },
        { document_id: 'd3', visible: false, opacity: 0.7 },
      ],
    });
    assert.equal(isUnderlaysViewWire(w), true);
    // D1 uložený ako viditeľný bez prepisu ide do pohľadu vypnutý (v 3D ho nikto nezapol).
    assert.equal(snapshotUnderlays([D1], {}, true).items[0].visible, false);
  });

  it('obnova nahradí prepisy celé: izolované 2NP ukáže len podklad 2NP', () => {
    const w = snapshotUnderlays([D1, D2], planUnderlaySet([D1, D2], {}, [{ document_id: 'd2', visible: true }], true).overrides, true);
    const { shown, overrides } = restoreUnderlays(w);
    assert.equal(shown, true);
    assert.equal(underlayIn3d(D1.placement, overrides.d1, !shown).visible, false);
    assert.equal(underlayIn3d(D2.placement, overrides.d2, !shown).visible, true);
  });

  it('isUnderlaysViewWire odmietne priehľadnosť mimo 0 až 1 a položku bez visible', () => {
    assert.equal(isUnderlaysViewWire({ show: true, items: [{ document_id: 'd1', visible: true, opacity: 2 }] }), false);
    assert.equal(isUnderlaysViewWire({ show: true, items: [{ document_id: 'd1', opacity: 0.5 }] }), false);
    assert.equal(isUnderlaysViewWire({ show: 'yes', items: [] }), false);
  });
});
