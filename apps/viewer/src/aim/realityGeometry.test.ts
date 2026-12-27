/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isClosed, MAX_POINTS, missing, shapeFromPath, sizeOf, thinned } from './realityGeometry.js';

const PAGE = { left: 100, top: 50, width: 1000, height: 500 };

describe('shapes of the layer Reality (AIM D-413)', () => {
  it('a cross is a box whichever way it is dragged, in % of the page', () => {
    const box = [{ x: 10, y: 20 }, { x: 30, y: 60 }];
    assert.deepEqual(shapeFromPath('cross', PAGE, [{ x: 200, y: 150 }, { x: 400, y: 350 }]), box);
    assert.deepEqual(shapeFromPath('cross', PAGE, [{ x: 400, y: 350 }, { x: 200, y: 150 }]), box);
    assert.equal(shapeFromPath('cross', PAGE, [{ x: 200, y: 150 }, { x: 400, y: 152 }]), null);
  });

  it('a line nearly along the page is made straight, an arrow keeps its tip', () => {
    const path = [{ x: 200, y: 150 }, { x: 600, y: 160 }];
    assert.deepEqual(shapeFromPath('line', PAGE, path), [{ x: 10, y: 20 }, { x: 50, y: 20 }]);
    assert.deepEqual(shapeFromPath('dim', PAGE, [{ x: 600, y: 450 }, { x: 598, y: 150 }]), [{ x: 50, y: 80 }, { x: 50, y: 20 }]);
    assert.deepEqual(shapeFromPath('arrow', PAGE, path), [{ x: 10, y: 20 }, { x: 50, y: 22 }]);
    assert.deepEqual(shapeFromPath('line', PAGE, [{ x: 200, y: 150 }, { x: 600, y: 350 }]), [{ x: 10, y: 20 }, { x: 50, y: 60 }]);
  });

  it('a click draws nothing and nothing leaves the page', () => {
    for (const kind of ['cross', 'line', 'free', 'dim', 'arrow'] as const) {
      assert.equal(shapeFromPath(kind, PAGE, [{ x: 200, y: 150 }, { x: 203, y: 152 }]), null, kind);
    }
    assert.deepEqual(shapeFromPath('arrow', PAGE, [{ x: 0, y: 0 }, { x: 5000, y: 5000 }]), [{ x: 0, y: 0 }, { x: 100, y: 100 }]);
    assert.equal(shapeFromPath('line', { ...PAGE, width: 0 }, [{ x: 0, y: 0 }, { x: 50, y: 50 }]), null);
  });

  it('a hand-drawn shape whose ends nearly meet is closed and never has too many points', () => {
    const ring = Array.from({ length: 1000 }, (_, i) => ({ x: 400 + 100 * Math.cos((i / 1000) * 6.25), y: 250 + 100 * Math.sin((i / 1000) * 6.25) }));
    const closed = shapeFromPath('free', PAGE, ring)!;
    assert.equal(closed.length, MAX_POINTS);
    assert.ok(isClosed(closed));
    assert.ok(!isClosed(shapeFromPath('free', PAGE, ring.slice(0, 500))!));
    assert.deepEqual(thinned([1, 2, 3, 4, 5], 3), [1, 3, 5]);
  });

  it('reads a size as people write it and says what is missing', () => {
    assert.deepEqual(['2 100', '900mm', '', '2,1', '0', '-5', '99999999'].map(sizeOf), [2100, 900, null, undefined, undefined, undefined, undefined]);
    assert.equal(missing({ kind: 'dim', text: '', size: '' }), 'needSize');
    assert.equal(missing({ kind: 'line', text: '', size: 'x' }), 'needSize');
    assert.equal(missing({ kind: 'arrow', text: ' ', size: '' }), 'needText');
    assert.equal(missing({ kind: 'cross', text: '', size: '' }), null);
  });
});
