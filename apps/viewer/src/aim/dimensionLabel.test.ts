/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dimensionLabel, MIN_LABEL_PX, visiblePart } from './dimensionLabel.js';

describe('popis kóty od hosta (AIM D-185)', () => {
  it('len dĺžka, bez rozpisu osí; desatinná čiarka podľa jazyka', () => {
    assert.equal(dimensionLabel(3.05, 200, { kind: 'height' }, {}, 'sk'), '3,050 m');
    assert.equal(dimensionLabel(0.625, 200, { kind: 'side' }, {}, 'en'), '0.625 m');
    assert.match(dimensionLabel(3.048, 200, {}, { LENGTHUNIT: 'ft' }, 'sk') ?? '', /^10.*ft$/);
  });

  it('krátka strana obrysu je bez popisu, výška ho má vždy', () => {
    assert.equal(dimensionLabel(0.5, MIN_LABEL_PX - 1, { kind: 'side' }, {}, 'sk'), null);
    assert.equal(dimensionLabel(0.5, MIN_LABEL_PX, { kind: 'side' }, {}, 'sk'), '0,500 m');
    assert.equal(dimensionLabel(0.15, 5, { kind: 'height' }, {}, 'sk'), '0,150 m');
    assert.equal(dimensionLabel(0.15, 5, {}, {}, 'sk'), '0,150 m');
  });

  it('odčítaná časť má jeden popis: odpočet a rozmery, z ktorých je', () => {
    assert.equal(dimensionLabel(1.6, 5, { kind: 'minus', value: 0.368, unit: 'm2', width: 0.23 }, {}, 'sk'), '- 0,37 m² (1,600 m x 0,230 m)');
    assert.equal(dimensionLabel(3.6, 5, { kind: 'minus', value: 0.54, unit: 'm2' }, {}, 'sk'), '- 0,54 m²');
    assert.equal(dimensionLabel(0.15, 5, { kind: 'minus', value: 34.64, unit: 'm3' }, {}, 'sk'), '- 34,64 m³ (0,150 m)');
    assert.equal(dimensionLabel(1.6, 500, { kind: 'minus' }, {}, 'sk'), null);
  });
});

describe('viditeľná časť kóty', () => {
  const p = (x: number) => ({ x, y: 0, z: 0, screenX: -1, screenY: -1 });
  /** Kamera vidí len x od 0 do 6, 10 px na meter. */
  const project = (v: { x: number }) => (v.x >= 0 && v.x <= 6 ? { x: v.x * 10, y: 0 } : null);
  it('koniec za kamerou sa skráti po hranicu záberu, celá mimo sa nekreslí', () => {
    assert.deepEqual(visiblePart(p(1), p(4), project), [{ x: 10, y: 0 }, { x: 40, y: 0 }]);
    const [a, b] = visiblePart(p(2), p(12), project)!;
    assert.equal(a.x, 20);
    assert.ok(Math.abs(b.x - 60) < 0.01);
    const through = visiblePart(p(-4), p(10), project)!;
    assert.ok(Math.abs(through[0].x) < 0.01 && Math.abs(through[1].x - 60) < 0.01);
    assert.equal(visiblePart(p(8), p(12), project), null);
  });
});
