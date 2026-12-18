/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  applyModelOps, isAimModelOpsMessage, resetModelOpsState,
  type AimModelOpsMessage, type StepTarget, type UndoStore,
} from './aimModelOps.js';

type Ref = { modelId: string; expressId: number };

function fakeTarget() {
  const calls: string[] = [];
  let next = 100;
  const storey: Ref = { modelId: 'm1', expressId: 7 };
  const add = (kind: string) => (_m: string, _s: number, p: { GlobalId: string }) => {
    calls.push(`${kind}:${p.GlobalId}`);
    const ref = { modelId: 'm1', expressId: next++ };
    return kind === 'wall' ? { wall: ref } : ref;
  };
  const target = {
    bim: {
      store: {
        addBeam: add('beam'), addColumn: add('column'), addSlab: add('slab'), addWall: add('wall'),
        removeEntity: (r: Ref) => calls.push(`remove:${r.expressId}`),
      },
      mutate: {
        setAttribute: (r: Ref, n: string, v: string) => calls.push(`attr:${r.expressId}:${n}=${v}`),
        setProperty: (r: Ref, ps: string, n: string, v: unknown) => calls.push(`prop:${r.expressId}:${ps}.${n}=${v}`),
        deleteProperty: (r: Ref, ps: string, n: string) => calls.push(`del:${r.expressId}:${ps}.${n}`),
      },
    },
    resolve: (guid: string) => (guid === 'STOREY' ? storey : guid === 'FILEWALL' ? { modelId: 'm1', expressId: 50 } : null),
  } as unknown as StepTarget;
  return { target, calls };
}

const msg = (over: Partial<AimModelOpsMessage>): AimModelOpsMessage => ({
  source: 'aim', type: 'AIM_MODEL_OPS', model: 'PAS', steps: [], highlight: [], by: 'AI', seq: 1, ...over,
});

describe('živé operácie nad modelom AIM (D-296)', () => {
  beforeEach(() => resetModelOpsState());

  it('rozpozná len správu od hosta so známymi krokmi', () => {
    assert.ok(isAimModelOpsMessage(msg({ steps: [{ kind: 'remove', guid: 'X' }] }), 'aim'));
    assert.ok(!isAimModelOpsMessage(msg({}), 'other'));
    assert.ok(!isAimModelOpsMessage({ ...msg({}), steps: [{ kind: 'drop_table' }] }, 'aim'));
  });

  it('pridá nosník s GlobalId zo servera, potom ho upraví a odoberie', () => {
    const { target, calls } = fakeTarget();
    const out = applyModelOps(msg({
      steps: [
        { kind: 'add', element: 'beam', guid: 'BEAM1', storey: 'STOREY', params: { Start: [0, 0, 3], End: [5, 0, 3] } },
        { kind: 'set_attribute', guid: 'BEAM1', name: 'Name', value: 'N1' },
        { kind: 'set_property', guid: 'BEAM1', pset: 'Pset_BeamCommon', name: 'LoadBearing', value: true },
      ],
      highlight: ['BEAM1'],
    }), target);
    assert.equal(out.applied, 3);
    assert.deepEqual(calls, ['beam:BEAM1', 'attr:100:Name=N1', 'prop:100:Pset_BeamCommon.LoadBearing=true']);
    assert.deepEqual(out.flash, [{ modelId: 'm1', expressId: 100 }]);

    const gone = applyModelOps(msg({ steps: [{ kind: 'remove', guid: 'BEAM1' }, { kind: 'set_attribute', guid: 'BEAM1', name: 'Name', value: 'x' }] }), target);
    assert.equal(gone.applied, 1);
    assert.match(gone.failed[0]!.reason, /not in the scene/);
  });

  it('stena vracia {wall}, prvok súboru sa nájde cez GlobalId', () => {
    const { target, calls } = fakeTarget();
    const out = applyModelOps(msg({
      steps: [
        { kind: 'add', element: 'wall', guid: 'W1', storey: 'STOREY', params: {} },
        { kind: 'set_attribute', guid: 'W1', name: 'Tag', value: 'S1' },
        { kind: 'delete_property', guid: 'FILEWALL', pset: 'P', name: 'A' },
      ],
    }), target);
    assert.equal(out.applied, 3);
    assert.deepEqual(calls, ['wall:W1', 'attr:100:Tag=S1', 'del:50:P.A']);
  });

  it('prehranie po načítaní nezabliká a začne mapu vytvorených prvkov odznova', () => {
    const { target } = fakeTarget();
    applyModelOps(msg({ steps: [{ kind: 'add', element: 'beam', guid: 'B', storey: 'STOREY', params: {} }] }), target);
    const replay = applyModelOps(msg({
      replay: true,
      steps: [{ kind: 'add', element: 'beam', guid: 'B', storey: 'STOREY', params: {} }],
      highlight: ['B'],
    }), target);
    assert.equal(replay.applied, 1);
    assert.deepEqual(replay.flash, []);
  });

  it('kroky AIM nezostanú v lokálnom undo osoby', () => {
    const { target } = fakeTarget();
    let stacks = new Map<string, unknown[]>([['m1', ['own']]]);
    const store: UndoStore = {
      getState: () => ({ undoStacks: stacks }),
      setState: (p) => { stacks = p.undoStacks; },
    };
    const t = target as unknown as { bim: { mutate: { setAttribute: (...a: unknown[]) => void } } };
    const orig = t.bim.mutate.setAttribute;
    t.bim.mutate.setAttribute = (...a: unknown[]) => { stacks.get('m1')!.push('ai'); orig(...a); };
    applyModelOps(msg({ steps: [{ kind: 'set_attribute', guid: 'FILEWALL', name: 'Name', value: 'x' }] }), target, store);
    assert.deepEqual(stacks.get('m1'), ['own']);
  });
});
