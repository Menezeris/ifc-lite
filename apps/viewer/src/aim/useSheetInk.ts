/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import { useEffect, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { InkRaster } from './drawingFit.js';
import { dropSheetInk, sheetInk } from './sheetInk.js';

/** The page as ink for laying what is dragged on its lines (AIM D-321); null while it is read, or when it cannot be. */
export function useSheetInk(pdf: PDFDocumentProxy, page: number): InkRaster | null {
  const [ink, setInk] = useState<InkRaster | null>(null);
  useEffect(() => {
    let stale = false;
    sheetInk(pdf, page).then((r) => {
      if (!stale) setInk(r);
    }).catch((err) => console.warn('AIM: no snapping to the lines of the drawing', err));
    return () => {
      stale = true;
      dropSheetInk();
    };
  }, [pdf, page]);
  return ink;
}
