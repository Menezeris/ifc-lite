/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Web Worker of the PDF tab: draws pages and crops of an open document (`pdfPageRasterEngine.ts`), so that zooming a
 * heavy drawing never holds the main thread (AIM D-305). The client is `pdfPageRaster.ts`. pdf.js parses in a worker of
 * its own, as on the main thread; where a worker cannot start another one, it parses here.
 */

import { openOffscreenPdf, pdfParserUrl, UnsupportedError } from './offscreenPdf.js';
import { PDFWorker } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFPageProxy } from 'pdfjs-dist';
import { joinPageLines } from './pdfLineJoin.js';
import { createRasterEngine, type EngineRender, type RasterJob } from './pdfPageRasterEngine.js';

export type PageRasterRequest =
  | { type: 'open'; doc: number; source: { url: string } | { data: Uint8Array } }
  | { type: 'close'; doc: number }
  | { type: 'cancel'; id: number }
  | ({ type: 'raster' } & RasterJob);

/** `image: null` = the job was cancelled. */
export type PageRasterResponse = { id: number; image: ImageBitmap | null } | { id: number; error: string; unsupported?: boolean };

const post = (message: PageRasterResponse, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(message, transfer);

interface OpenDocument { task: ReturnType<typeof openOffscreenPdf>; parser: Worker | null }
const documents = new Map<number, OpenDocument>();

function open(doc: number, source: { url: string } | { data: Uint8Array }): void {
  const parser = typeof Worker === 'undefined' ? null : new Worker(pdfParserUrl, { type: 'module' });
  const task = openOffscreenPdf(source, parser ? { worker: PDFWorker.create({ port: parser }) } : {});
  task.promise.catch(() => undefined); // each raster of it reports the failure
  documents.set(doc, { task, parser });
}

function close(doc: number): void {
  const held = documents.get(doc);
  if (!held) return;
  documents.delete(doc);
  engine.close(doc);
  void held.task.destroy().catch(() => undefined).then(() => held.parser?.terminate());
}

const turns: (() => void)[] = [];
const channel = new MessageChannel();
channel.port1.onmessage = () => turns.shift()?.();

const engine = createRasterEngine<PDFPageProxy, ImageBitmap>({
  getPage: async (doc, page) => {
    const held = documents.get(doc);
    if (!held) throw new Error('PDF document is not open');
    return joinPageLines(await (await held.task.promise).getPage(page));
  },
  render: (page, job) => {
    const canvas = new OffscreenCanvas(Math.max(1, Math.ceil(job.width)), Math.max(1, Math.ceil(job.height)));
    // On the CPU, like the canvases of pdf.js itself: hundreds of thousands of short lines choke a GPU canvas
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new UnsupportedError('OffscreenCanvas 2D context unavailable');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const task = page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport: page.getViewport({ scale: job.scale, offsetX: -job.x, offsetY: -job.y }),
    });
    // pdf.js types `onContinue` as a bare Function
    return { task: task as unknown as EngineRender, image: () => canvas.transferToImageBitmap() };
  },
  yieldTo: (next) => { turns.push(next); channel.port2.postMessage(0); },
});

self.onmessage = async (event: MessageEvent<PageRasterRequest>) => {
  const req = event.data;
  if (req.type === 'open') return open(req.doc, req.source);
  if (req.type === 'close') return close(req.doc);
  if (req.type === 'cancel') return engine.cancel(req.id);
  if (req.type !== 'raster') return; // pdf.js parsing in this thread talks on the same port
  try {
    const image = await engine.raster(req);
    post({ id: req.id, image }, image ? [image] : []);
  } catch (err) {
    post({ id: req.id, error: err instanceof Error ? err.message : String(err), ...(err instanceof UnsupportedError ? { unsupported: true } : {}) });
  }
};
