/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The way from the open photo to others (AIM D-453; Samuel 28 Dec: "pridat nieco ze dalsiu fotku na tom istom meiste alebo ...
 * dalsi bod kde je fotka"): another date of the same place and the next place, in the bar of a linked 360 photo and in the
 * quick look. Shift + arrows change the date, Page Up and Page Down the place.
 */

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

import { useTranslation } from '@/i18n';
import { photoSteps, type PhotoSteps } from './photoSteps.js';
import type { SiteRecord } from './siteRecordList.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { useSiteRecordGroups } from './useSiteRecordGroups.js';

const TYPING = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]';
const ARROW = 'inline-flex h-11 w-8 items-center justify-center touch-manipulation hover:bg-background/15 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:w-11';

export function usePhotoSteps(openId: string | undefined, linked: boolean): PhotoSteps | null {
  const groups = useSiteRecordGroups(useCapturePinsStore((s) => s.records));
  return openId ? photoSteps(groups, openId, linked) : null;
}

const dateOf = (record: SiteRecord, locale: string) => (record.takenAt ? new Date(record.takenAt).toLocaleDateString(locale) : null);

interface StepsProps {
  steps: PhotoSteps;
  onGo: (record: SiteRecord) => void;
  /** The photo does not turn, so the arrows alone change the date. */
  plainArrows?: boolean;
  /** False while the keys belong to the view beside it. */
  listens?: () => boolean;
}

export function AimPhotoSteps({ steps, onGo, plainArrows = false, listens }: StepsProps) {
  const { t, locale } = useTranslation();
  const [open, setOpen] = useState(false);
  const { dates, date, places, place } = steps;
  const older = dates[date - 1];
  const newer = dates[date + 1];
  // One goes round: after the last place comes the first one.
  const placeAt = (by: number) => (places.length > 1 ? places[(place + by + places.length) % places.length].record : undefined);
  const go = (record: SiteRecord | undefined) => {
    setOpen(false);
    if (record) onGo(record);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || listens?.() === false) return;
      if (e.target instanceof Element && e.target.closest(TYPING)) return;
      const sideways = e.shiftKey || plainArrows;
      const goes: Record<string, SiteRecord | undefined> = {
        ...(sideways ? { ArrowLeft: older, ArrowRight: newer } : {}),
        PageUp: placeAt(-1),
        PageDown: placeAt(1),
      };
      if (!(e.key in goes)) return;
      e.preventDefault();
      e.stopPropagation();
      go(goes[e.key]);
    };
    // Before the viewer's own keys, which move the camera.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const shown = dateOf(dates[date], locale) ?? t('aimFork.photoLook.noDate');
  const arrow = (name: string, label: string, target: SiteRecord | undefined, Icon: typeof ChevronLeft) => (
    <button type="button" className={ARROW} disabled={!target} title={label} aria-label={label} onClick={() => go(target)} data-aim-photo-step={name}>
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
  return (
    <>
      <div className="relative flex h-11 shrink-0 items-center bg-background/15" data-aim-photo-dates={dates.length}>
        {dates.length > 1 ? (
          <>
            {arrow('older', t('aimFork.photoLook.older'), older, ChevronLeft)}
            <button type="button" aria-expanded={open} title={t('aimFork.photoLook.dates')} onClick={() => setOpen((v) => !v)}
              className="inline-flex h-11 items-center gap-1 whitespace-nowrap touch-manipulation hover:bg-background/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring">
              {shown}
              <ChevronDown className={`h-3.5 w-3.5 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {arrow('newer', t('aimFork.photoLook.newer'), newer, ChevronRight)}
          </>
        ) : (
          <span className="whitespace-nowrap px-3">{shown}</span>
        )}
        {open && (
          <ul className="absolute left-0 top-full z-10 max-h-72 min-w-full overflow-y-auto border border-border bg-background py-1 font-normal text-foreground shadow-md">
            {[...dates].reverse().map((record) => (
              <li key={record.id}>
                <button type="button" aria-current={record === dates[date]} onClick={() => go(record)} data-aim-photo-date={record.id}
                  className={`flex min-h-11 w-full items-center gap-3 whitespace-nowrap px-3 text-left hover:bg-muted ${record === dates[date] ? 'bg-muted font-medium' : ''}`}>
                  {dateOf(record, locale) ?? t('aimFork.photoLook.noDate')}
                  {record.kind === 'pano360' && <span className="text-xs text-muted-foreground">360</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {places.length > 1 && (
        <div className="flex h-11 shrink-0 items-center bg-background/15" data-aim-photo-places={places.length}>
          {arrow('previous', t('aimFork.photoLook.previousPlace'), placeAt(-1), ChevronLeft)}
          <span className="whitespace-nowrap" title={places[place]?.record.room}>
            <span className="@max-3xl:sr-only">{t('aimFork.photoLook.place')} </span>
            {t('aimFork.photoLook.placeOf', { index: place + 1, count: places.length })}
          </span>
          {arrow('next', t('aimFork.photoLook.nextPlace'), placeAt(1), ChevronRight)}
        </div>
      )}
    </>
  );
}
