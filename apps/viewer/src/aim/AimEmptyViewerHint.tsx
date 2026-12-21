/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// AIM-FORK (D-261): the empty viewer inside the AIM host has no ifc-lite start screen; this one line tells a person
// where models are opened instead of leaving a blank canvas.
import { Box } from 'lucide-react';
import { useTranslation } from '@/i18n';

export function AimEmptyViewerHint() {
  const { t } = useTranslation();
  return (
    <div className="flex max-w-md flex-col items-center gap-2 text-center text-muted-foreground" data-testid="aim-empty-viewer-hint">
      <Box className="h-8 w-8" aria-hidden="true" />
      <p className="text-sm font-medium text-foreground">{t('aimFork.empty.title')}</p>
      <p className="text-xs">{t('aimFork.empty.hint')}</p>
    </div>
  );
}
