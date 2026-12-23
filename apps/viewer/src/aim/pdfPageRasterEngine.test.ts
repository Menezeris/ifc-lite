/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createRasterEngine, KEEP_PAGES, type EngineRender, type RasterJob } from './pdfPageRasterEngine.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const job = (id: number, whole: boolean, page = 1): RasterJob => ({ id, doc: 1, page, scale: 1, x: 0, y: 0, width: 10, height: 10, whole });

function setup() {
  const renders = new Map<number, { task: EngineRender; done: () => void; cancelled: boolean }>();
  const cleaned: number[] = [];
  const engine = createRasterEngine<{ cleanup(): void }, string>({
    getPage: async (_doc, page) => ({ cleanup: () => { cleaned.push(page); } }),
    render: (_page, j) => {
      let resolve = () => {};
      let reject: (err: Error) => void = () => {};
      const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
      const entry = { task: { promise, cancel: () => { entry.cancelled = true; reject(new Error('cancelled')); }, onContinue: null } as EngineRender, done: resolve, cancelled: false };
      renders.set(j.id, entry);
      return { task: entry.task, image: () => `image ${j.id}` };
    },
    yieldTo: (next) => next(),
  });
  return { engine, renders, cleaned };
}

it('a crop pauses the whole page until it is done', async () => {
  const { engine, renders } = setup();
  const base = engine.raster(job(1, true));
  await tick();
  const crop = engine.raster(job(2, false));
  await tick();
  let went = 0;
  renders.get(1)!.task.onContinue!(() => { went += 1; });
  assert.equal(went, 0);
  renders.get(2)!.task.onContinue!(() => { went += 10; });
  assert.equal(went, 10);
  renders.get(2)!.done();
  assert.equal(await crop, 'image 2');
  assert.equal(went, 11);
  renders.get(1)!.done();
  assert.equal(await base, 'image 1');
});

it('a cancelled job stops drawing and one still waiting never starts', async () => {
  const { engine, renders } = setup();
  const first = engine.raster(job(1, true));
  const second = engine.raster(job(2, true));
  await tick();
  engine.cancel(2);
  engine.cancel(1);
  assert.equal(renders.get(1)!.cancelled, true);
  assert.deepEqual(await Promise.all([first, second]), [null, null]);
  assert.equal(renders.has(2), false);
});

it('only the last pages keep their parsed operations', async () => {
  const { engine, renders, cleaned } = setup();
  for (let p = 1; p <= KEEP_PAGES + 1; p++) {
    const done = engine.raster(job(p, true, p));
    await tick();
    renders.get(p)!.done();
    await done;
  }
  assert.deepEqual(cleaned, [1]);
});
