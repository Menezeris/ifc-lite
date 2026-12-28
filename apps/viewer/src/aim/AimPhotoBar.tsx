/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The bar over the 3D view while it looks from a 360 photo (AIM D-371 addendum 4; Samuel 27 Dec: "neni jasne ze mam spustene
 * to prehliadanie 360 fotiek a neviem z toho vystupit"): it names the photo and ends the link, also by Esc and also when
 * the viewer stands in its own window. The photo stays open in the host.
 */

import { useEffect, type ReactNode } from 'react';
import { Lock, LockOpen, Undo2, X } from 'lucide-react';

import { useTranslation } from '@/i18n';
import { SOURCE } from './bridge-core.js';
import { AimPhotoSteps } from './AimPhotoSteps.js';
import { endPhotoCamera, postPhotoCamera, usePhotoCamera } from './photoCamera.js';
import type { PhotoSteps } from './photoSteps.js';
import type { SiteRecord } from './siteRecordList.js';

const TYPING = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]';

const BUTTON = 'inline-flex h-11 shrink-0 items-center gap-1.5 bg-background/15 px-3 touch-manipulation hover:bg-background/25 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring';

interface BarProps {
  /** Other dates of the place and other places with a photo (AIM D-453). */
  steps?: PhotoSteps | null;
  onGo?: (record: SiteRecord) => void;
  /** What else the mode offers (the floor plan). */
  children?: ReactNode;
}

export function AimPhotoBar({ steps, onGo, children }: BarProps) {
  const { t } = useTranslation();
  const label = usePhotoCamera((s) => s.camera?.label);
  const locked = usePhotoCamera((s) => s.camera?.locked);
  const away = usePhotoCamera((s) => s.away);
  const lockText = t(locked ? 'aimFork.photoMode.locked' : 'aimFork.photoMode.lock');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (e.target instanceof Element && e.target.closest(TYPING)) return;
      e.stopPropagation();
      endPhotoCamera();
    };
    // Before the viewer's own Esc, which clears the selection: the photo is what the person sees as open.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <div role="status" className="@container pointer-events-auto absolute inset-x-0 top-0 z-20 bg-primary text-sm font-medium text-primary-foreground" data-aim-photo-bar>
      <div className="flex min-h-11 flex-wrap items-center justify-end gap-px pl-4">
      <span className="min-w-24 flex-1 truncate" title={label}>{away ? t('aimFork.photoMode.away') : label ? t('aimFork.photoMode.named', { name: label }) : t('aimFork.photoMode.label')}</span>
      {away ? (
        <button type="button" onClick={() => usePhotoCamera.setState({ away: false })} data-aim-photo-back className={BUTTON}>
          <Undo2 className="h-4 w-4" aria-hidden="true" />
          {t('aimFork.photoMode.back')}
        </button>
      ) : (
        <>
          {steps && onGo && <AimPhotoSteps steps={steps} onGo={onGo} />}
          {locked !== undefined && (
            <button type="button" aria-pressed={locked} title={lockText} data-aim-photo-lock className={BUTTON}
              onClick={() => postPhotoCamera({ source: SOURCE, type: 'PHOTO_LOCK' })}>
              {locked ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />}
              <span className="@max-3xl:sr-only">{lockText}</span>
            </button>
          )}
          {children}
        </>
      )}
      <button type="button" title={t('aimFork.photoMode.end')} onClick={endPhotoCamera} data-aim-photo-end className={BUTTON}>
        <X className="h-4 w-4" aria-hidden="true" />
        <span className="@max-xl:sr-only">{t('aimFork.photoMode.end')}</span>
      </button>
      </div>
    </div>
  );
}
