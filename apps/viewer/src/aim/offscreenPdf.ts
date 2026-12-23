/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * pdf.js on an OffscreenCanvas, shared by the raster workers (`underlayRaster.worker.ts`, `pdfPageRaster.worker.ts`):
 * fonts are drawn as curves (a worker has no `document.fonts`). SVG filters of pdf.js need the DOM, so a page that uses
 * one throws and the main thread draws it instead.
 */

import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { pdfDecoderOptions } from './pdfDecoderData.js';

GlobalWorkerOptions.workerSrc = workerUrl;

export { workerUrl as pdfParserUrl };

/** Same as `DOCUMENT_OPTIONS` in `lib/pdf/rasterize.ts`: range requests, no full download. */
const DOCUMENT_OPTIONS = { disableAutoFetch: true, disableStream: true, rangeChunkSize: 262144 } as const;

interface OffscreenTarget { canvas: OffscreenCanvas | null; context: OffscreenCanvasRenderingContext2D | null }

export class UnsupportedError extends Error {}

export class OffscreenCanvasFactory {
  create(width: number, height: number): OffscreenTarget {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new UnsupportedError('OffscreenCanvas 2D context unavailable');
    return { canvas, context };
  }
  reset(target: OffscreenTarget, width: number, height: number): void {
    if (!target.canvas) return;
    target.canvas.width = width;
    target.canvas.height = height;
  }
  destroy(target: OffscreenTarget): void {
    if (target.canvas) target.canvas.width = target.canvas.height = 0;
    target.canvas = null;
    target.context = null;
  }
}

/** SVG filters need the DOM: the identity passes, others throw (the main thread then draws the page). */
class NoDomFilterFactory {
  addFilter(maps?: number[][] | null): string {
    if (!maps || maps.every((map) => map.every((value, index) => value === index))) return 'none';
    throw new Error('PDF transfer filter needs the DOM');
  }
  addHCMFilter(): string { return 'none'; }
  addHighlightHCMFilter(): string { return 'none'; }
  addAlphaFilter(): string { throw new Error('PDF alpha filter needs the DOM'); }
  addLuminosityFilter(): string { throw new Error('PDF luminosity filter needs the DOM'); }
  destroy(): void {}
}

/** Opens a document in this worker; `extra` goes to `getDocument` (e.g. a parser worker of its own). */
export function openOffscreenPdf(source: { url: string } | { data: Uint8Array }, extra: Record<string, unknown> = {}) {
  if (typeof OffscreenCanvas === 'undefined') throw new UnsupportedError('OffscreenCanvas unavailable in workers');
  return getDocument({
    // A URL object: pdf.js resolves a string against `window.location`, which a worker does not have
    ...('url' in source ? { url: new URL(source.url, self.location.href) } : source),
    ...DOCUMENT_OPTIONS,
    ...pdfDecoderOptions,
    CanvasFactory: OffscreenCanvasFactory,
    FilterFactory: NoDomFilterFactory,
    disableFontFace: true,
    useSystemFonts: false,
    ...extra,
  } as Parameters<typeof getDocument>[0]);
}
