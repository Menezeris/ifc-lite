/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RelationshipType } from '@ifc-lite/data';
import { createVisibleWatch, readVisibleWatch, visibleGuids, type VisibleModel } from './visibleWatch.js';

// AIM D-424: the host's table follows what is visible in 3D.

describe('visibleGuids', () => {
  // A storey (1) holds a curtain wall (2) with two members (3, 4); a door (5) has no GlobalId.
  const types: Record<number, string> = { 1: 'IfcBuildingStorey', 2: 'IfcCurtainWall', 3: 'IfcMember', 4: 'IfcMember', 5: 'IfcDoor' };
  const parents: Record<number, number[]> = { 2: [1], 3: [2], 4: [2] };
  const model: VisibleModel = {
    ifcDataStore: {
      entities: { getGlobalId: (id) => (id === 5 ? '' : `guid-${id}`), getTypeName: (id) => types[id] ?? '' },
      relationships: { getRelated: (id, type, dir) => (type === RelationshipType.Aggregates && dir === 'inverse' ? parents[id] ?? [] : []) },
    },
  };

  it('names the whole of the visible parts once, never the storey', () => {
    const refs = [3, 4, 5].map((expressId) => ({ modelId: 'm', expressId }));
    assert.deepEqual(visibleGuids(new Map([['m', model]]), refs), ['guid-3', 'guid-2', 'guid-4']);
  });

  it('skips a model that is gone and ends on a cycle of a broken file', () => {
    const cycle: VisibleModel = {
      ifcDataStore: {
        entities: { getGlobalId: (id) => `c-${id}`, getTypeName: () => 'IfcElementAssembly' },
        relationships: { getRelated: (id) => [id === 1 ? 2 : 1] },
      },
    };
    const refs = [{ modelId: 'c', expressId: 1 }, { modelId: 'gone', expressId: 1 }];
    assert.deepEqual(visibleGuids(new Map([['c', cycle]]), refs), ['c-1', 'c-2']);
  });
});

describe('readVisibleWatch', () => {
  it('takes only the known shape', () => {
    assert.deepEqual(readVisibleWatch({ active: true }), { active: true, ownIsolation: false });
    assert.deepEqual(readVisibleWatch({ active: true, ownIsolation: true }), { active: true, ownIsolation: true });
    for (const bad of [null, {}, { active: 'yes' }, { active: true, ownIsolation: 1 }]) assert.equal(readVisibleWatch(bad), null);
  });
});

describe('createVisibleWatch', () => {
  function harness() {
    const state = { hidden: 0, busy: false };
    const posts: Array<{ guids: string[]; models: number }> = [];
    let listener: (() => void) | null = null;
    let pending: (() => void) | null = null;
    let reads = 0;
    const watch = createVisibleWatch({
      getState: () => state,
      subscribe: (fn) => { listener = fn; return () => { listener = null; }; },
      busy: (s) => s.busy,
      fingerprint: (s) => String(s.hidden),
      read: (s, own) => { reads++; return { guids: [`${s.hidden}`, own ? 'own' : 'all'], models: 1 }; },
      post: (a) => posts.push(a),
      later: (fn) => { pending = fn; return () => { pending = null; }; },
    });
    return {
      state, posts, watch,
      change: (patch: Partial<typeof state>) => { Object.assign(state, patch); listener?.(); },
      settle: () => { const fn = pending; pending = null; fn?.(); },
      reads: () => reads, listening: () => listener !== null, waiting: () => pending !== null,
    };
  }

  it('answers at once and then only when the visible set changed', () => {
    const h = harness();
    h.watch.set({ active: true, ownIsolation: false });
    h.settle();
    h.change({}); // a selection, a camera move
    h.settle();
    h.change({ hidden: 1 });
    h.change({ hidden: 2 });
    h.settle();
    assert.deepEqual(h.posts.map((p) => p.guids[0]), ['0', '2']);
    assert.equal(h.reads(), 2);
  });

  it('waits until the geometry has streamed in', () => {
    const h = harness();
    h.state.busy = true;
    h.watch.set({ active: true, ownIsolation: false });
    h.settle();
    assert.equal(h.posts.length, 0);
    h.change({ busy: false });
    h.settle();
    assert.equal(h.posts.length, 1);
  });

  it('reads again when the host says the isolation is its own, or asks once more', () => {
    const h = harness();
    h.watch.set({ active: true, ownIsolation: false });
    h.settle();
    h.watch.set({ active: true, ownIsolation: true });
    h.settle();
    h.watch.set({ active: true, ownIsolation: true });
    h.settle();
    assert.deepEqual(h.posts.map((p) => p.guids[1]), ['all', 'own', 'own']);
  });

  it('ends with active: false', () => {
    const h = harness();
    h.watch.set({ active: true, ownIsolation: false });
    h.watch.set({ active: false, ownIsolation: false });
    assert.equal(h.listening(), false);
    assert.equal(h.waiting(), false);
    assert.equal(h.posts.length, 0);
  });
});
