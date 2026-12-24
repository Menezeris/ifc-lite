/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Bodka polohy a klin smeru pohľadu kamery na stránke kalibrovaného PDF (AIM D-161 bod 8, #282).
 * Montuje sa z bloku AIM-FORK v `PdfDocumentView.tsx` (`PdfPage`), takže funguje v záložke aj
 * v dlaždici. Kamera sa sleduje len pri zapnutom vypínači a len na strane, ktorú výkres kalibruje.
 */

import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useViewerStore } from '@/store';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { useCameraTickSubscription } from './useCameraTickSubscription';
import { useAimPlanPosition, reportPlanMarker } from './aimPlanPosition.js';
import { planMarker } from './planPosition.js';
import { AimPlanSiteNotePins } from './AimSiteNotePins.js';
import { AimDigitizeLayer } from './AimDigitizeLayer.js';
import { useRoomsEdit } from './roomsEdit.js';
import type { PDFDocumentProxy } from 'pdfjs-dist';

const AimSheetWalls = lazy(() => import('./AimSheetWalls.js').then((m) => ({ default: m.AimSheetWalls })));

/** Everything AIM draws over a plan page: the camera marker, the site note pins (AIM D-272, AimSiteNotePins.tsx) and
 * the drawing digitization (D-292, AimDigitizeLayer.tsx; it needs the page size from pdf.js), and over it the walls being corrected (D-320,
 * AimSheetWalls.tsx). */
export function AimPlanMarker({ docId, page, pdf }: { docId: string; page: number; pdf?: PDFDocumentProxy | null }) {
  const walls = useRoomsEdit((s) => s.edit?.view === 'sheet' && s.edit.documentId === docId && s.edit.page?.page === page);
  return (
    <>
      <CameraPlanMarker docId={docId} page={page} />
      <AimPlanSiteNotePins docId={docId} page={page} />
      <AimDigitizeLayer docId={docId} page={page} pdf={pdf} />
      {walls && pdf ? <Suspense fallback={null}><AimSheetWalls pdf={pdf} page={page} /></Suspense> : null}
    </>
  );
}

function CameraPlanMarker({ docId, page }: { docId: string; page: number }) {
  const enabled = useAimPlanPosition((s) => s.enabled);
  const placement = useViewerStore((s) => s.underlayDrawings.get(docId)?.placement ?? null);
  const models = useViewerStore((s) => s.models);
  const getViewpoint = useViewerStore((s) => s.cameraCallbacks.getViewpoint);
  const active = enabled && !!placement && placement.page === page;
  const tick = useCameraTickSubscription(getViewpoint, active);
  const offset = useMemo(() => {
    const first = [...models.values()].find((m) => m.geometryResult?.coordinateInfo);
    return totalYupOffset(first?.geometryResult?.coordinateInfo);
  }, [models]);
  const marker = useMemo(() => {
    if (!active || !placement) return null;
    const vp = useViewerStore.getState().cameraCallbacks.getViewpoint?.();
    return vp ? planMarker(placement, offset, vp) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, placement, offset, tick]);
  useEffect(() => {
    reportPlanMarker(docId, page, marker);
    return () => reportPlanMarker(docId, page, null);
  }, [docId, page, marker]);
  if (!marker) return null;
  return (
    <span
      className="pointer-events-none absolute z-10"
      style={{ left: `${marker.left}%`, top: `${marker.top}%` }}
      data-aim-plan-marker
      data-doc-id={docId}
      data-heading={Math.round(marker.angleDeg)}
      data-outside={marker.outside ? 'true' : undefined}
    >
      <svg
        width="88"
        height="88"
        viewBox="-44 -44 88 88"
        className="absolute"
        style={{ left: '-44px', top: '-44px', transform: `rotate(${marker.angleDeg}deg)` }}
        aria-hidden
      >
        <path
          d="M 0 0 L -19 -38 A 42.5 42.5 0 0 1 19 -38 Z"
          fill="rgb(16 185 129 / 0.30)"
          stroke="rgb(16 185 129 / 0.55)"
          strokeWidth="1"
        />
      </svg>
      {/* Kamera mimo výkresu: dutá bodka na okraji strany, klin ukazuje skutočný smer pohľadu */}
      <span
        className={`absolute -left-[7px] -top-[7px] block size-3.5 rounded-full border-2 shadow ${marker.outside ? 'border-emerald-500 bg-background' : 'border-background bg-emerald-500'}`}
      />
    </span>
  );
}
