/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { createPdfPageRasterizer, type PageRasterWorker } from './pdfPageRaster.js';
import type { PageRasterRequest, PageRasterResponse } from './pdfPageRaster.worker.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const bitmap = (tag: string) => { const b = { tag, closed: false, close() { b.closed = true; } }; return b as unknown as ImageBitmap & { tag: string; closed: boolean }; };
const pdf = (numPages = 1) => ({
  numPages,
  getPage: async () => ({ getViewport: () => ({ width: 200, height: 100 }) }),
  getData: async () => new Uint8Array(4),
}) as unknown as PDFDocumentProxy;

class FakeWorker implements PageRasterWorker {
  onmessage: ((event: MessageEvent<PageRasterResponse>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  sent: PageRasterRequest[] = [];
  terminated = false;
  postMessage(message: PageRasterRequest) { this.sent.push(message); }
  terminate() { this.terminated = true; }
  answer(data: PageRasterResponse) { this.onmessage?.({ data } as MessageEvent<PageRasterResponse>); }
  jobs() { return this.sent.filter((m) => m.type === 'raster'); }
  types() { return this.sent.map((m) => m.type); }
}

function setup(idleMs = 5) {
  const workers: FakeWorker[] = [];
  const main: string[] = [];
  const raster = createPdfPageRasterizer({
    workerFactory: () => { const w = new FakeWorker(); workers.push(w); return w; },
    rasterizePage: async (_d, page, px) => { main.push(`page ${page} ${px}`); return { image: bitmap('main'), width: px, height: 1, pageSizePts: [200, 100], pixelsPerPoint: 1 }; },
    rasterizeRegion: async (_d, page) => { main.push(`crop ${page}`); return { image: bitmap('main'), width: 1, height: 1 }; },
    idleMs,
  });
  return { raster, workers, main };
}

it('the worker draws, a one-page drawing goes to it once as bytes', async () => {
  const { raster, workers, main } = setup();
  const doc = pdf();
  raster.hold(doc, 'http://x/a.pdf');
  const page = raster.page(doc, 1, 1000, new AbortController().signal);
  await tick();
  const [w] = workers;
  assert.deepEqual(w.types(), ['open', 'raster']);
  assert.ok('data' in (w.sent[0] as { source: object }).source);
  const first = w.jobs()[0];
  assert.deepEqual([first.scale, first.width, first.height, first.whole], [5, 1000, 500, true]);
  w.answer({ id: first.id, image: bitmap('worker') });
  assert.equal(((await page).image as unknown as { tag: string }).tag, 'worker');
  void raster.crop(doc, 1, { x0: 100, y0: 50, x1: 300, y1: 150, width: 2000 }, 2, new AbortController().signal);
  await tick();
  assert.deepEqual(w.types(), ['open', 'raster', 'raster']);
  const crop = w.jobs()[1];
  assert.deepEqual([crop.scale, crop.x, crop.y, crop.width, crop.height, crop.whole], [20, 200, 100, 400, 200, false]);
  assert.deepEqual(main, []);
});

it('an aborted raster is cancelled in the worker and never drawn on the main thread', async () => {
  const { raster, workers, main } = setup();
  const doc = pdf(5);
  raster.hold(doc, 'http://x/a.pdf');
  const abort = new AbortController();
  const page = raster.page(doc, 1, 1000, abort.signal);
  await tick();
  abort.abort();
  await assert.rejects(page, { name: 'AbortError' });
  assert.deepEqual(workers[0].types(), ['open', 'raster', 'cancel']);
  const late = bitmap('late');
  workers[0].answer({ id: workers[0].jobs()[0].id, image: late });
  assert.equal(late.closed, true);
  assert.deepEqual(main, []);
});

it('a page the worker cannot draw is drawn on the main thread, from then on directly', async () => {
  const { raster, workers, main } = setup();
  const doc = pdf();
  raster.hold(doc, 'http://x/a.pdf');
  const page = raster.page(doc, 1, 1000, new AbortController().signal);
  await tick();
  workers[0].answer({ id: workers[0].jobs()[0].id, error: 'filter needs the DOM' });
  await page;
  await raster.page(doc, 1, 2000, new AbortController().signal);
  assert.deepEqual(main, ['page 1 1000', 'page 1 2000']);
  assert.equal(workers[0].jobs().length, 1);
});

it('a crashed worker is not started again', async () => {
  const { raster, workers, main } = setup();
  const doc = pdf();
  raster.hold(doc, 'http://x/a.pdf');
  const page = raster.page(doc, 1, 1000, new AbortController().signal);
  await tick();
  workers[0].onerror?.({ message: 'boom' } as unknown as Event);
  await page;
  await raster.page(doc, 2, 1000, new AbortController().signal);
  assert.equal(workers.length, 1);
  assert.equal(main.length, 2);
});

it('the worker ends once no tab shows a PDF, not on a switch of tabs', async () => {
  const { raster, workers } = setup(20);
  const doc = pdf();
  const release = raster.hold(doc, 'http://x/a.pdf');
  void raster.page(doc, 1, 1000, new AbortController().signal).catch(() => {});
  await tick();
  release();
  const again = raster.hold(doc, 'http://x/a.pdf');
  await tick(40);
  assert.equal(workers[0].terminated, false);
  again();
  await tick(40);
  assert.equal(workers[0].terminated, true);
});
