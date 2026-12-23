/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Web Worker: jedna strana PDF podkladu na OffscreenCanvas cez pdf.js (legacy build ako
 * `lib/pdf/rasterize.ts`), výsledok ako ImageBitmap (transfer). Klient je `underlayRasterClient.ts`.
 * Rovnaké voľby dokumentu a dekodéry (`pdfDecoderData.ts`) ako v hlavnom vlákne; písma sa kreslia ako
 * krivky (`disableFontFace`, worker nemá `document.fonts`). Filtre pdf.js, ktoré potrebujú DOM (SVG),
 * worker nevie: vtedy hlási chybu a stranu nakreslí hlavné vlákno.
 */

import { joinPageLines } from './pdfLineJoin.js';
import { OffscreenCanvasFactory, openOffscreenPdf, UnsupportedError } from './offscreenPdf.js';
import { underlayRasterScale, type UnderlayRasterRequest, type UnderlayRasterResponse } from './underlayRasterClient.js';

async function rasterize(req: UnderlayRasterRequest): Promise<ImageBitmap> {
  const loadingTask = openOffscreenPdf({ url: req.url });
  try {
    const doc = await loadingTask.promise;
    const page = joinPageLines(await doc.getPage(req.page));
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: underlayRasterScale([base.width, base.height], req.targetPx, req.maxTextureDimension) });
    const factory = new OffscreenCanvasFactory();
    const target = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const canvas = target.canvas!;
    const context = target.context!;
    // White paper, as on the main thread (`rasterizePdfPage`)
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;
    return canvas.transferToImageBitmap();
  } finally {
    void loadingTask.destroy();
  }
}

self.onmessage = async (event: MessageEvent<UnderlayRasterRequest>) => {
  const req = event.data;
  let response: UnderlayRasterResponse;
  try {
    const image = await rasterize(req);
    (self as unknown as Worker).postMessage({ id: req.id, image } satisfies UnderlayRasterResponse, [image]);
    return;
  } catch (err) {
    response = { id: req.id, error: err instanceof Error ? err.message : String(err), ...(err instanceof UnsupportedError ? { unsupported: true } : {}) };
  }
  (self as unknown as Worker).postMessage(response);
};
