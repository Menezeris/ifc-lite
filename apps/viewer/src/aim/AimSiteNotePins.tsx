/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Site notes on a floor plan page (AIM D-272). Mounted from the AIM-FORK block of `PdfPage` next to AimPlanMarker:
 * - the pins of the notes (CAPTURES_LOAD) on this page: a pin's own plan anchor, else its 3D point projected through
 *   the page's calibration when it lies on the page's storey; a click opens the note in the host (CAPTURE_PIN_CLICK);
 * - in place mode a transparent layer takes the click and sends the plan pin with its 3D point to the host.
 * Also the place mode banner over the 3D view (`AimSiteNotePlacingBanner`).
 */

import { useEffect, useMemo } from 'react';
import { Camera, Orbit, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { totalYupOffset } from '@/lib/geo/coordinate-frame';
import { useCapturePinsStore } from './capturePinsStore.js';
import { placeSiteNote, useSiteNotePlace } from './siteNotePlace.js';
import { pinOnPage, planPick } from './siteNoteGeometry.js';

function useModelOffset() {
  const models = useViewerStore((s) => s.models);
  return useMemo(() => {
    const first = [...models.values()].find((m) => m.geometryResult?.coordinateInfo);
    return totalYupOffset(first?.geometryResult?.coordinateInfo);
  }, [models]);
}

export function AimPlanSiteNotePins({ docId, page }: { docId: string; page: number }) {
  const placement = useViewerStore((s) => s.underlayDrawings.get(docId)?.placement ?? null);
  const pins = useCapturePinsStore((s) => s.pins);
  const clickPin = useCapturePinsStore((s) => s.clickPin);
  const placing = useSiteNotePlace((s) => s.placing);
  const offset = useModelOffset();
  const onPage = placement && placement.page === page;

  const shown = useMemo(() => {
    if (!onPage || !placement) return [];
    return pins.flatMap((pin) => {
      const at = pinOnPage(placement, offset, docId, pin);
      return at ? [{ pin, at }] : [];
    });
  }, [onPage, placement, pins, offset, docId]);

  if (!onPage || !placement) return null;

  return (
    <>
      {shown.map(({ pin, at }) => {
        const Icon = pin.kind === 'pano360' ? Orbit : Camera;
        return (
          <button
            key={pin.id}
            type="button"
            title={pin.name}
            data-aim-plan-site-note={pin.id}
            className="absolute z-20 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-background bg-sky-600 text-white shadow hover:bg-sky-700"
            style={{ left: `${at.left}%`, top: `${at.top}%` }}
            onClick={(e) => {
              e.stopPropagation();
              clickPin(pin.id);
            }}
          >
            <Icon className="size-3.5" aria-hidden />
          </button>
        );
      })}
      {placing && (
        <div
          className="absolute inset-0 z-30 cursor-crosshair bg-sky-500/5"
          data-aim-site-note-plan-target
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const u = (e.clientX - rect.left) / rect.width;
            const v = (e.clientY - rect.top) / rect.height;
            const pick = planPick(placement, offset, docId, u, v);
            placeSiteNote({ guid: null, storeyGuid: placement.storeyGuid, world: pick.world, yaw: null, plan: pick.plan });
          }}
        />
      )}
    </>
  );
}

export function AimSiteNotePlacingBanner() {
  const { t } = useTranslation();
  const placing = useSiteNotePlace((s) => s.placing);
  const cancel = useSiteNotePlace((s) => s.cancel);
  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placing, cancel]);
  if (!placing) return null;
  return (
    <div
      className="pointer-events-auto absolute left-1/2 top-3 z-30 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full bg-sky-600 px-3 py-1 text-xs text-white shadow"
      role="status"
      data-aim-site-note-placing
    >
      <Camera className="size-3.5 shrink-0" aria-hidden />
      <span>{t('aimFork.siteNote.placing')}</span>
      <button type="button" onClick={cancel} aria-label={t('aimFork.siteNote.cancel')} className="rounded-full p-0.5 hover:bg-white/20">
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
