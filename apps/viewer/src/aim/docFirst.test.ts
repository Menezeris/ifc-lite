/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Drawing first, models after it (AIM D-305): the gate before a model parse. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDocFirst } from './docFirst.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function watch(p: Promise<void>) {
  const state = { done: false };
  void p.then(() => { state.done = true; });
  return state;
}

describe('docFirst', () => {
  it('holds nothing when no document is requested', async () => {
    const gate = createDocFirst(10_000, 10_000);
    await gate.settled();
  });

  it('waits for the last raster, also one started by the resized pane', async () => {
    const gate = createDocFirst(10_000, 60);
    gate.request('d1');
    const waiting = watch(gate.settled());
    gate.drawing('d1')();
    await sleep(20);
    const second = gate.drawing('d1');
    await sleep(100);
    assert.equal(waiting.done, false);
    second();
    await sleep(120);
    assert.equal(waiting.done, true);
  });

  it('a page that announced a document waits for the one the host names, not for another', async () => {
    const gate = createDocFirst(10_000, 10);
    gate.request(null);
    gate.request('d1');
    const waiting = watch(gate.settled());
    gate.drawing('other')();
    await sleep(40);
    assert.equal(waiting.done, false);
    gate.drawing('d1')();
    await sleep(40);
    assert.equal(waiting.done, true);
  });

  it('a closed or broken document and a slow one do not hold the models', async () => {
    const closed = createDocFirst(10_000, 10_000);
    closed.request('d1');
    closed.drop('other');
    const waiting = watch(closed.settled());
    await sleep(5);
    assert.equal(waiting.done, false);
    closed.drop('d1');
    await sleep(5);
    assert.equal(waiting.done, true);

    const slow = createDocFirst(30, 10_000);
    slow.request('d1');
    slow.drawing('d1');
    const slowWait = watch(slow.settled());
    await sleep(60);
    assert.equal(slowWait.done, true);
  });
});
