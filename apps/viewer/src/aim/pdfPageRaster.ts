/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Rasters of the PDF tab (AIM D-305): `pdfPageRaster.worker.ts` draws, the main thread only shows the finished picture.
 * Every raster takes an AbortSignal, so a zoom step the person has already left stops at once. A page the worker cannot
 * draw (an SVG filter of pdf.js, a browser without OffscreenCanvas, a crashed worker) is drawn on the main thread.
 */

import type { PDFDocumentProxy } from 'pdfjs-dist';
import { rasterizePdfPage, rasterizePdfRegion } from '../lib/pdf/rasterize.js';
import type { PageRasterRequest, PageRasterResponse } from './pdfPageRaster.worker.js';
import type { PageCrop } from './pdfSharpCrop.js';

export interface PageRaster { image: ImageBitmap; width: number; height: number }

export interface PageRasterWorker {
  onmessage: ((event: MessageEvent<PageRasterResponse>) => void) | null;
  onerror: ((event: Event) => void) | null;
  postMessage(message: PageRasterRequest, transfer?: Transferable[]): void;
  terminate(): void;
}

export interface PageRasterOptions {
  /** null = this browser has no usable worker. */
  workerFactory: () => PageRasterWorker | null;
  rasterizePage: typeof rasterizePdfPage;
  rasterizeRegion: typeof rasterizePdfRegion;
  onWorkerError?: (message: string) => void;
  /** How long the worker lives once no tab shows a PDF (its parsed drawing takes tens to hundreds of MB). */
  idleMs?: number;
}

export interface PdfPageRasterizer {
  /** A tab shows the document; the result ends that. */
  hold: (pdf: PDFDocumentProxy, url: string) => () => void;
  /** The whole page, longest edge `targetPx` device px. Rejects with the signal's reason when aborted. */
  page: (pdf: PDFDocumentProxy, page: number, targetPx: number, signal: AbortSignal) => Promise<PageRaster>;
  /** One crop at the page width it was computed for. */
  crop: (pdf: PDFDocumentProxy, page: number, crop: PageCrop, dpr: number, signal: AbortSignal) => Promise<PageRaster>;
}

type Size = { x: number; y: number; width: number; height: number; scale: number; whole: boolean };

export function createPdfPageRasterizer(opts: PageRasterOptions): PdfPageRasterizer {
  const idleMs = opts.idleMs ?? 30_000;
  let worker: PageRasterWorker | null = null;
  let disabled = false;
  let sequence = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const jobs = new Map<number, { resolve: (image: ImageBitmap | null) => void; reject: (err: Error) => void }>();
  /** Documents of the shown tabs; `opened` = known to the worker (it gets the bytes or the address once). */
  const docs = new Map<PDFDocumentProxy, { id: number; url: string; holders: number; opened: Promise<void> | null }>();
  /** Pages only the main thread can draw. */
  const mainOnly = new WeakMap<PDFDocumentProxy, Set<number>>();

  const stop = (reason: string) => {
    worker?.terminate();
    worker = null;
    for (const doc of docs.values()) doc.opened = null;
    for (const job of jobs.values()) job.reject(new Error(reason));
    jobs.clear();
  };
  const disable = (reason: string) => { disabled = true; stop(reason); };

  const start = (): PageRasterWorker | null => {
    if (disabled || worker) return worker;
    try {
      worker = opts.workerFactory();
    } catch (err) {
      opts.onWorkerError?.(`worker did not start: ${String(err)}`);
    }
    if (!worker) { disabled = true; return null; }
    worker.onmessage = ({ data }) => {
      // pdf.js may parse in the worker's own thread and talk on the same port: not ours
      if (!data || typeof data !== 'object' || typeof data.id !== 'number') return;
      const job = jobs.get(data.id);
      jobs.delete(data.id);
      if ('image' in data) {
        if (job) job.resolve(data.image);
        else data.image?.close();
        return;
      }
      if (data.unsupported) disable(data.error);
      job?.reject(new Error(data.error));
    };
    worker.onerror = (event) => {
      event.preventDefault?.();
      disable(`worker crashed: ${(event as ErrorEvent).message ?? 'error'}`);
    };
    return worker;
  };

  /** A one-page drawing is handed over as bytes (one download); a longer document is read by ranges from its address. */
  const open = async (pdf: PDFDocumentProxy, doc: { id: number; url: string }): Promise<void> => {
    if (pdf.numPages > 1) return void worker?.postMessage({ type: 'open', doc: doc.id, source: { url: doc.url } });
    const data = await pdf.getData();
    worker?.postMessage({ type: 'open', doc: doc.id, source: { data } }, [data.buffer as ArrayBuffer]);
  };

  /** The worker's picture, or null when the main thread has to draw it. */
  const inWorker = async (pdf: PDFDocumentProxy, page: number, size: Size, signal: AbortSignal): Promise<ImageBitmap | null> => {
    const doc = docs.get(pdf);
    if (!doc || mainOnly.get(pdf)?.has(page) || !start()) return null;
    let id = 0;
    const onAbort = () => {
      if (!jobs.has(id)) return;
      worker?.postMessage({ type: 'cancel', id });
      jobs.get(id)!.reject(signal.reason as Error);
      jobs.delete(id);
    };
    try {
      await (doc.opened ??= open(pdf, doc));
      signal.throwIfAborted();
      const to = worker;
      if (!to) return null;
      return await new Promise<ImageBitmap | null>((resolve, reject) => {
        id = ++sequence;
        jobs.set(id, { resolve, reject });
        signal.addEventListener('abort', onAbort, { once: true });
        to.postMessage({ type: 'raster', id, doc: doc.id, page, ...size });
      });
    } catch (err) {
      signal.throwIfAborted();
      opts.onWorkerError?.(err instanceof Error ? err.message : String(err));
      mainOnly.set(pdf, (mainOnly.get(pdf) ?? new Set()).add(page));
      return null;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  };

  return {
    hold: (pdf, url) => {
      clearTimeout(idle);
      const doc = docs.get(pdf) ?? { id: ++sequence, url, holders: 0, opened: null };
      docs.set(pdf, doc);
      doc.holders += 1;
      let held = true;
      return () => {
        if (!held) return;
        held = false;
        doc.holders -= 1;
        const shown = [...docs.values()].some((d) => d.holders > 0);
        // The last document stays open for a moment (a switch of tabs unmounts it), others close with their tab
        if (!shown) {
          clearTimeout(idle);
          idle = setTimeout(() => { stop('no PDF is shown'); docs.clear(); }, idleMs);
        }
        for (const [other, d] of docs) {
          if (d.holders > 0 || (!shown && d === doc)) continue;
          docs.delete(other);
          if (d.opened) void d.opened.then(() => worker?.postMessage({ type: 'close', doc: d.id }), () => undefined);
        }
      };
    },
    page: async (pdf, page, targetPx, signal) => {
      const base = (await pdf.getPage(page)).getViewport({ scale: 1 });
      signal.throwIfAborted();
      const scale = targetPx / Math.max(base.width, base.height);
      const width = Math.ceil(base.width * scale);
      const height = Math.ceil(base.height * scale);
      const image = await inWorker(pdf, page, { x: 0, y: 0, width, height, scale, whole: true }, signal);
      return image ? { image, width, height } : opts.rasterizePage(pdf, page, targetPx, targetPx, signal);
    },
    crop: async (pdf, page, crop, dpr, signal) => {
      const base = (await pdf.getPage(page)).getViewport({ scale: 1 });
      signal.throwIfAborted();
      const scale = (crop.width * dpr) / base.width;
      const region = { x: crop.x0 * dpr, y: crop.y0 * dpr, width: Math.max(1, Math.ceil((crop.x1 - crop.x0) * dpr)), height: Math.max(1, Math.ceil((crop.y1 - crop.y0) * dpr)) };
      const image = await inWorker(pdf, page, { ...region, scale, whole: false }, signal);
      return image ? { image, width: region.width, height: region.height } : opts.rasterizeRegion(pdf, page, scale, region, signal);
    },
  };
}

export const pdfPageRaster = createPdfPageRasterizer({
  workerFactory: () =>
    typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined'
      ? null
      : (new Worker(new URL('./pdfPageRaster.worker.ts', import.meta.url), { type: 'module' }) as unknown as PageRasterWorker),
  rasterizePage: rasterizePdfPage,
  rasterizeRegion: rasterizePdfRegion,
  onWorkerError: (message) => console.warn(`pdf document view: worker raster failed, drawing on the main thread (${message})`),
});

/** Moves the picture into a canvas without a copy; the bitmap is spent. */
export function rasterCanvas(raster: PageRaster): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = raster.width;
  canvas.height = raster.height;
  const target = canvas.getContext('bitmaprenderer');
  if (target) target.transferFromImageBitmap(raster.image);
  else canvas.getContext('2d')?.drawImage(raster.image, 0, 0);
  raster.image.close();
  return canvas;
}
