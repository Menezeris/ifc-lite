/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The page of a drawing as ink for fitting walls to its lines (AIM D-321, drawingFit.ts): drawn once, the last one is kept. */

import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { InkRaster } from './drawingFit.js';
import { pdfPageRaster } from './pdfPageRaster.js';

/** Two pixels in a point (about 9 mm at 1:50), less on a sheet that would not fit in this many pixels. */
const PX_PER_PT = 2;
const MAX_PIXELS = 24_000_000;
/** Read back in strips, so that the picture is never in memory twice. */
const STRIP_PX = 512;

let last: { pdf: PDFDocumentProxy; page: number; ink: Promise<InkRaster> } | null = null;

export function sheetInk(pdf: PDFDocumentProxy, page: number): Promise<InkRaster> {
  if (last?.pdf === pdf && last.page === page) return last.ink;
  const ink = readInk(pdf, page);
  last = { pdf, page, ink };
  ink.catch(() => {
    if (last?.ink === ink) last = null;
  });
  return ink;
}

/** The editor closed: the picture is not needed any more. */
export function dropSheetInk(): void {
  last = null;
}

async function readInk(pdf: PDFDocumentProxy, page: number): Promise<InkRaster> {
  const size = (await pdf.getPage(page)).getViewport({ scale: 1 });
  const scale = Math.min(PX_PER_PT, Math.sqrt(MAX_PIXELS / (size.width * size.height)));
  const { image, width, height } = await pdfPageRaster.page(pdf, page, Math.max(size.width, size.height) * scale, new AbortController().signal);
  const ink = new Uint8Array(width * height);
  const strip = document.createElement('canvas');
  strip.width = width;
  strip.height = Math.min(STRIP_PX, height);
  const ctx = strip.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no 2D canvas');
  for (let y = 0; y < height; y += strip.height) {
    const rows = Math.min(strip.height, height - y);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, strip.height);
    ctx.drawImage(image, 0, -y);
    const { data } = ctx.getImageData(0, 0, width, rows);
    for (let i = 0, at = y * width; i < width * rows; i += 1, at += 1) {
      const o = i * 4;
      ink[at] = 255 - Math.round(0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]);
    }
  }
  image.close?.();
  return { ink, width, height };
}
