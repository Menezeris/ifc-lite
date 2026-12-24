/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The walls and openings of a floor plan corrected over its PDF (AIM D-320: view = the drawing tab, underlay = the drawing).
 * Metres of the plan go through the page (`sheetPlan.ts`) to pixels of the shown page; what is dragged or drawn lays
 * itself on the lines of the drawing (`sheetFit.ts`).
 */

import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { eventPt, usePageBox } from './AimDigitizeLayer.js';
import { SNAP_PX, WallCanvas, type WallProjection } from './AimWallCanvas.js';
import { toPercent } from './digitizePlan.js';
import type { InkRaster } from './drawingFit.js';
import { useRoomsEdit } from './roomsEdit.js';
import { dropSheetInk, sheetInk } from './sheetInk.js';
import { fitOn } from './sheetFit.js';
import { metresPerPoint, toPage, toPlan } from './sheetPlan.js';

/** What lies further from a line of the drawing than this was not meant to be on it. */
const FIT_M = 0.15;

function useInk(pdf: PDFDocumentProxy, page: number): InkRaster | null {
  const [ink, setInk] = useState<InkRaster | null>(null);
  useEffect(() => {
    let stale = false;
    sheetInk(pdf, page).then((r) => {
      if (!stale) setInk(r);
    }).catch((err) => console.warn('AIM walls: no snapping to the lines of the drawing', err));
    return () => {
      stale = true;
      dropSheetInk();
    };
  }, [pdf, page]);
  return ink;
}

export function AimSheetWalls({ pdf, page }: { pdf: PDFDocumentProxy; page: number }) {
  const affine = useRoomsEdit((s) => s.edit?.page?.affine ?? null);
  const tool = useRoomsEdit((s) => s.tool);
  const box = usePageBox(pdf, page, true);
  const ink = useInk(pdf, page);
  const rootRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  let projection: WallProjection | null = null;
  if (box && affine && size && size.w > 0) {
    const pxPerM = size.w / (box[2] - box[0]) / metresPerPoint(affine);
    const reach = SNAP_PX / pxPerM;
    projection = {
      pxPerM,
      toScreen: (p) => {
        const at = toPercent(box, [...toPage(affine, p)]);
        return { x: (at.x / 100) * size.w, y: (at.y / 100) * size.h };
      },
      pointAt: (x, y) => {
        const pt = eventPt({ clientX: x, clientY: y }, rootRef.current, box);
        return pt && { p: toPlan(affine, pt), reach };
      },
      accepts: (e) => !!rootRef.current?.contains(e.target as Node | null),
      ...(ink ? { fit: fitOn(ink, box, affine, Math.min(reach, FIT_M)) } : {}),
    };
  }
  return (
    <div
      ref={rootRef}
      className={`absolute inset-0 z-20 ${tool === 'select' ? 'pointer-events-none' : 'cursor-crosshair'}`}
      data-aim-sheet-walls-layer
      data-fit={ink ? 'ready' : 'reading'}
    >
      {projection ? <WallCanvas projection={projection} /> : null}
    </div>
  );
}
