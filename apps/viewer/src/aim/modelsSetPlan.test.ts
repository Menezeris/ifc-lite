/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dedupeUrls, isNoopPlan, planModelsSet } from './modelsSetPlan.js';

const A = 'https://x.example/ifc/archive/A/v001.ifc.gz';
const B = 'https://x.example/ifc/archive/B/v004.ifc.gz';
const C = 'https://x.example/ifc/archive/C/v002.ifc.gz';
const B5 = 'https://x.example/ifc/archive/B/v005.ifc.gz';
const loaded = [{ url: A, modelId: 'a' }, { url: B, modelId: 'b' }];

describe('planModelsSet (AIM D-236)', () => {
  it('adds new URLs in list order', () => {
    assert.deepEqual(planModelsSet(loaded, [A, C, B]), { remove: [], add: [C] });
    assert.deepEqual(planModelsSet([], [C, A]), { remove: [], add: [C, A] });
  });

  it('removes models missing from the list', () => {
    assert.deepEqual(planModelsSet(loaded, [B]), { remove: ['a'], add: [] });
  });

  it('a new revision of the same model is a remove plus an add', () => {
    assert.deepEqual(planModelsSet(loaded, [A, B5]), { remove: ['b'], add: [B5] });
  });

  it('a reorder alone and the same list again are no-ops', () => {
    assert.ok(isNoopPlan(planModelsSet(loaded, [B, A])));
    assert.ok(isNoopPlan(planModelsSet(loaded, [A, B])));
  });

  it('duplicates and blanks count once', () => {
    assert.deepEqual(dedupeUrls([C, ' ', C, A, ` ${A} `]), [C, A]);
    assert.deepEqual(planModelsSet(loaded, [A, C, C, B]), { remove: [], add: [C] });
  });

  it('an empty list unloads everything', () => {
    assert.deepEqual(planModelsSet(loaded, []), { remove: ['a', 'b'], add: [] });
  });
});
