/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Site notes on a floor plan page (AIM D-272). Rendered by AimPlanMarker (one AIM-FORK block in `PdfPage`):
 * - the pins of the notes (CAPTURES_LOAD) on this page: a pin's own plan anchor, else its 3D point projected through
 *   the page's calibration when it lies on the page's storey; a click opens the note in the host (CAPTURE_PIN_CLICK);
 * - in place mode a transparent layer takes the click and sends the plan pin with its 3D point to the host.
 * Also the place mode banner over the 3D view (`AimSiteNotePlacingBanner`) and the line about pins without a place
 * (`AimLostPinsNotice`).
 */

import { useEffect, useMemo, useState } from 'react';
import { Camera, MapPinOff, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { useCapturePinEdit } from './capturePinEdit.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { placeSiteNote, useSiteNotePlace } from './siteNotePlace.js';
import { pageHeading, pinOnPage, planPick } from './siteNoteGeometry.js';
import { useModelOffset, usePlacedPins } from './capturePinPlace.js';
import { PIN_TONES, pinIcon, pinTone } from './capturePinLook.js';

export function AimPlanSiteNotePins({ docId, page }: { docId: string; page: number }) {
  const placement = useViewerStore((s) => s.underlayDrawings.get(docId)?.placement ?? null);
  const pins = usePlacedPins();
  const clickPin = useCapturePinsStore((s) => s.clickPin);
  const placing = useSiteNotePlace((s) => s.placing);
  const offset = useModelOffset();
  const onPage = placement && placement.page === page;

  const shown = useMemo(() => {
    if (!onPage || !placement) return [];
    return pins.flatMap((pin) => {
      const at = pinOnPage(placement, offset, docId, pin);
      const heading = at && pin.kind === 'photo' && typeof pin.yaw === 'number' ? pageHeading(placement, at, pin.yaw) : null;
      return at ? [{ pin, at, heading }] : [];
    });
  }, [onPage, placement, pins, offset, docId]);

  if (!onPage || !placement) return null;

  return (
    <>
      {shown.map(({ pin, at, heading }) => {
        const Icon = pinIcon(pin);
        return (
          <div key={pin.id}>
          {(heading !== null || pin.kind === 'pano360') && (
            <svg
              viewBox="-40 -40 80 80"
              className="pointer-events-none absolute z-10 size-20"
              style={{ left: `${at.left}%`, top: `${at.top}%`, transform: `translate(-50%, -50%) rotate(${heading ?? 0}deg)` }}
              aria-hidden
            >
              {pin.kind === 'pano360'
                ? <circle r="26" className="fill-sky-500/15 stroke-sky-600" strokeWidth="1.5" />
                : <path d="M0 0 L36 -24 A43 43 0 0 1 36 24 Z" className="fill-sky-500/25 stroke-sky-600" strokeWidth="1.5" />}
            </svg>
          )}
          <button
            type="button"
            title={pin.name}
            data-aim-plan-site-note={pin.id}
            className={`absolute z-20 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-background text-white shadow hover:brightness-90 ${PIN_TONES[pinTone(pin, false)].badge}`}
            style={{ left: `${at.left}%`, top: `${at.top}%` }}
            onClick={(e) => {
              e.stopPropagation();
              clickPin(pin.id);
            }}
          >
            <Icon className="size-3.5" aria-hidden />
          </button>
          </div>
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

/** The "Pins" toggle is on and some records have no place in the scene: say how many and where to find them (D-362). */
export function AimLostPinsNotice({ lost }: { lost: number }) {
  const { t } = useTranslation();
  const visible = useCapturePinsStore((s) => s.visible);
  // The host asked to move a pin that has no place: the edit cannot begin, so say why.
  const editing = useCapturePinEdit((s) => s.id !== null && s.draft === null);
  // The card of a running edit stands at the same spot.
  const moving = useCapturePinEdit((s) => s.draft !== null);
  const loading = useViewerStore((s) => s.loading);
  const hasModel = useViewerStore((s) => s.models.size > 0);
  const [closedAt, setClosedAt] = useState(0);
  // Closed for this many records; a further one says it again.
  if (!(visible || editing) || moving || loading || !hasModel || lost <= closedAt) return null;
  return (
    <div
      className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-md border bg-background/95 px-3 py-1.5 text-xs shadow"
      role="status"
      data-aim-lost-pins={lost}
    >
      <MapPinOff className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span>{t('aimFork.records.pinsLost', { count: lost })}</span>
      <button type="button" onClick={() => setClosedAt(lost)} aria-label={t('aimFork.records.pinsLostClose')} className="rounded p-0.5 hover:bg-muted">
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
