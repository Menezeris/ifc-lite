/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The bar over the 3D view while it looks from a 360 photo (AIM D-371 addendum 4; Samuel 27 Dec: "neni jasne ze mam spustene
 * to prehliadanie 360 fotiek a neviem z toho vystupit"): it names the photo and ends the link, also by Esc and also when
 * the viewer stands in its own window. The photo stays open in the host.
 */

import { useEffect } from 'react';
import { X } from 'lucide-react';

import { useTranslation } from '@/i18n';
import { endPhotoCamera, usePhotoCamera } from './photoCamera.js';

const TYPING = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]';

export function AimPhotoBar() {
  const { t } = useTranslation();
  const label = usePhotoCamera((s) => s.camera?.label);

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
    <div role="status" className="pointer-events-auto absolute inset-x-0 top-0 z-20 flex h-11 items-center gap-2 bg-primary pl-4 text-sm font-medium text-primary-foreground" data-aim-photo-bar>
      <span className="min-w-0 flex-1 truncate" title={label}>{label ? t('aimFork.photoMode.named', { name: label }) : t('aimFork.photoMode.label')}</span>
      <button type="button" onClick={endPhotoCamera} data-aim-photo-end
        className="inline-flex h-11 shrink-0 items-center gap-1.5 bg-background/15 px-4 touch-manipulation hover:bg-background/25 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring">
        <X className="h-4 w-4" aria-hidden="true" />
        {t('aimFork.photoMode.end')}
      </button>
    </div>
  );
}
