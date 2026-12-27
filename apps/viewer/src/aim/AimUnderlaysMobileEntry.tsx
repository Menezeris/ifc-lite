/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Underlays" in the list of panels of the narrow layout (Samuel 27 Dec): it has no ribbon, so without this line the
 * calibrated drawings could not be switched on there at all. Only when the host sent some drawings.
 */

import { Map as MapIcon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { isAimUiProfile } from './aimUiProfile.js';

export function AimUnderlaysMobileEntry({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const some = useViewerStore((s) => s.underlayDrawings.size > 0);
  // Outside the AIM profile the panel is in the list already.
  if (!some || !isAimUiProfile()) return null;
  return (
    <li className="border-b border-border/70">
      <button type="button" data-aim-underlays-mobile onClick={onOpen}
        className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-sm touch-manipulation active:bg-muted">
        <MapIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        {t('aimFork.underlays.menuLabel')}
      </button>
    </li>
  );
}
