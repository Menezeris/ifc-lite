/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Drafts of shapes the AI proposes over the model (AIM D-480): moving, turning, the way to the host and the card. */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, render } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { AimModelDrafts, heldOf } from './AimModelDrafts';
import { carried, type DraftPart, gripOf, type ModelDraft, ringOf, snapTurn, toModel, toWorld, turned } from './modelDraft.js';
import { draftMeshes } from './modelDraftMesh.js';
import { decide, handleModelDrafts, partsOf, place, setModelDraftsPost, useModelDrafts } from './modelDraftsStore.js';

const box = (over: Partial<DraftPart> = {}): DraftPart => ({ id: 'p1', name: 'Grill', outline: [[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]], height: 1, at: [10, 5, 3], turn: 0, can_turn: true, ...over });
const draft = (over: Partial<ModelDraft> = {}): ModelDraft => ({
  id: 'd1', model: 'ASR', name: 'Grill', note: null, status: 'proposed', version: 1, parts: [box()], comment: null, error: null, confirm_url: null, created: [], live: false, by: 'AI', builds: true, can_decide: true, ...over,
});
const all = (...ids: string[]) => new Set(ids);

describe('the shape of a draft (AIM D-480)', () => {
  it('goes to the scene and back through the shift of the model', () => {
    const offset = { x: 100, y: 7, z: -50 };
    assert.deepEqual(toWorld([110, 40, 10], offset), { x: 10, y: 3, z: 10 });
    assert.deepEqual(toModel({ x: 10, y: 3, z: 10 }, offset), [110, 40, 10]);
  });

  it('turns several parts together around their middle', () => {
    const parts = [box({ at: [0, 0, 0] }), box({ id: 'p2', at: [4, 0, 0] })];
    const [a, b] = turned(parts, all('p1', 'p2'), [2, 0], 90);
    assert.deepEqual([a.at, a.turn, b.at, b.turn], [[2, -2, 0], 90, [2, 2, 0], 90]);
    assert.deepEqual(ringOf(a)[0].map((v) => Math.round(v * 10) / 10), [2.5, -3]);
  });

  it('leaves the pieces of a network where they are (AIM D-495)', () => {
    const parts = [box({ fixed: true, can_turn: false }), box({ id: 'p2' })];
    assert.deepEqual(carried(parts, all('p1', 'p2'), [1, 0, 0]).map((p) => p.at[0]), [10, 11]);
    assert.equal(turned(parts, all('p1', 'p2'), [0, 0], 90)[0].turn, 0);
    assert.deepEqual(heldOf(parts, null).map((p) => p.id), ['p2']);
  });

  it('moves only what is held and never the mark of a removal', () => {
    const parts = [box(), box({ id: 'p2' }), box({ id: 'p3', removes: true })];
    assert.deepEqual(carried(parts, all('p1', 'p3'), [1, 0, 0.5]).map((p) => p.at), [[11, 5, 3.5], [10, 5, 3], [10, 5, 3]]);
  });

  it('holds right angles, and the grip is the middle of what is held', () => {
    assert.equal(snapTurn(87), 90);
    assert.equal(snapTurn(60), 60);
    assert.deepEqual(gripOf([box()]).at, [10, 5, 3]);
    assert.equal(gripOf([box(), box({ at: [10, 5, 5] })]).top, 6);
  });

  it('gives every part a body of its own at its place', () => {
    const meshes = draftMeshes([{ draft: draft({ parts: [box(), box({ id: 'p2', removes: true })] }), parts: [box(), box({ id: 'p2', removes: true })], offset: { x: 0, y: 0, z: 0 } }]);
    assert.equal(new Set(meshes.map((m) => m.expressId)).size, 2);
    const ys = meshes[0].positions.filter((_, i) => i % 3 === 1);
    assert.deepEqual([Math.min(...ys), Math.max(...ys)], [3, 4]);
    assert.notDeepEqual(meshes[0].color, meshes[1].color);
  });
});

describe('drafts between the host and the person (AIM D-480)', () => {
  let sent: Array<Record<string, unknown>> = [];
  const load = (...drafts: ModelDraft[]) => act(() => void handleModelDrafts({ type: 'AIM_MODEL_DRAFTS', drafts }));
  beforeEach(() => { sent = []; setModelDraftsPost((m) => sent.push(m as Record<string, unknown>)); });
  afterEach(() => { cleanup(); setModelDraftsPost(null); });

  it('keeps the shape in the hand of the person when an older answer comes, and gives it back after a refusal', () => {
    load(draft());
    const moved = [box({ at: [12, 5, 3] })];
    place('d1', moved);
    decide(draft(), 'move');
    assert.deepEqual(sent[0], { source: 'aim-bridge', type: 'MODEL_DRAFT_DECIDE', draftId: 'd1', version: 1, decision: 'move', parts: [{ id: 'p1', at: [12, 5, 3], turn: 0 }] });
    load(draft({ version: 2, parts: [box({ at: [11, 5, 3] })] }));
    const now = () => partsOf(useModelDrafts.getState(), useModelDrafts.getState().drafts[0])[0].at[0];
    assert.equal(now(), 12);
    act(() => void handleModelDrafts({ type: 'AIM_MODEL_DRAFTS', drafts: [draft({ version: 2, parts: [box({ at: [11, 5, 3] })] })], problem: { draftId: 'd1', code: 'draft_changed' } }));
    assert.equal(now(), 11);
    assert.equal(useModelDrafts.getState().problem, 'draft_changed');
  });

  it('shows a new draft first and drops one with a broken shape', () => {
    load(draft());
    load(draft(), draft({ id: 'd2' }), { ...draft({ id: 'd3' }), parts: [{ ...box(), at: [1, Number.NaN, 0] }] });
    assert.deepEqual(useModelDrafts.getState().drafts.map((d) => d.id), ['d1', 'd2']);
    assert.equal(useModelDrafts.getState().selected, 'd2');
  });

  const press = (ui: Element, name: string) => { const b = ui.querySelector<HTMLButtonElement>(`[data-aim-draft-${name}]`); assert.ok(b, name); act(() => b.click()); };
  const show = () => {
    act(() => useViewerStore.setState((s) => ({ cameraCallbacks: { ...s.cameraCallbacks, projectToScreen: (p: { x: number; y: number }) => ({ x: p.x, y: p.y }), setAuthoringOverlayMeshes: () => {}, clearAuthoringOverlayMeshes: () => {} } })));
    return render(<AimModelDrafts />);
  };

  it('approves at the place on screen, once', () => {
    load(draft());
    const ui = show();
    act(() => place('d1', [box({ at: [12, 5, 3], turn: 90 })]));
    press(ui, 'approve');
    assert.deepEqual([sent[0].decision, sent[0].parts], ['approve', [{ id: 'p1', at: [12, 5, 3], turn: 90 }]]);
    assert.equal(ui.querySelector<HTMLButtonElement>('[data-aim-draft-approve]')?.disabled, true);
  });

  it('returns only with a note', () => {
    load(draft());
    const ui = show();
    press(ui, 'return');
    assert.equal(ui.querySelector<HTMLButtonElement>('[data-aim-draft-send]')?.disabled, true);
    const note = ui.querySelector('textarea')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Smaller ');
      note.dispatchEvent(new Event('input', { bubbles: true }));
    });
    press(ui, 'send');
    assert.deepEqual([sent[0].decision, sent[0].comment], ['return', 'Smaller']);
  });

  it('lets a reader only look, and a removal has no handles', () => {
    load(draft({ can_decide: false }));
    const ui = show();
    assert.equal(ui.querySelector('[data-aim-draft-approve]'), null);
    assert.equal(ui.querySelector('[data-aim-draft-handle]'), null);
    load(draft({ version: 2, parts: [box({ removes: true, can_turn: false })] }));
    assert.ok(ui.querySelector('[data-aim-draft-approve]'));
    assert.equal(ui.querySelector('[data-aim-draft-handle]'), null);
  });

  it('puts the shape away once the finished element is in the scene', () => {
    load(draft({ status: 'done', live: true }));
    const ui = show();
    assert.equal(ui.querySelector('[data-aim-draft-card]'), null);
    load(draft({ id: 'd2', status: 'done', created: ['0new'] }));
    assert.ok(ui.querySelector('[data-aim-draft-card="done"]'));
  });
});
