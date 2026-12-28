/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The group Overovanie (D-185) on the ribbon tab Analyze, beside the validation of data (AIM D-444; before on the AIM tab). Only in the AIM host. */

import { lazy, Suspense } from 'react';
import { Ruler } from 'lucide-react';
import { RibbonContentLargeButton, RibbonGroup, RibbonGroupDivider } from '@/components/viewer/ribbon/primitives';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { VerifyRibbonUi } from './AimVerifyRibbonGroup';
import { useAimIcdd } from './aimIcddStore';
import { useAimPanelStore } from './aimPanelStore';
import { useAimVerify } from './aimVerifyStore';

// Lazy: gets the entry-chunk primitives from here, not by import.
const AimVerifyRibbonGroup = lazy(() => import('./AimVerifyRibbonGroup').then((m) => ({ default: m.AimVerifyRibbonGroup })));
const UI: VerifyRibbonUi = {
  Group: RibbonGroup,
  Button: RibbonContentLargeButton,
  menu: { Menu: DropdownMenu, Trigger: DropdownMenuTrigger, Content: DropdownMenuContent, Item: DropdownMenuItem } as VerifyRibbonUi['menu'],
  icon: Ruler,
};

export function AimVerifyAnalyze() {
  const embedded = useAimPanelStore((s) => s.embedded);
  const hostReady = useAimIcdd((s) => s.hostReady);
  const busy = useAimVerify((s) => (s.runAll?.busy ? s.runAll.check : null));
  if (!embedded) return null;
  return (
    <>
      <RibbonGroupDivider />
      <Suspense fallback={null}><AimVerifyRibbonGroup ui={UI} hostAvailable={hostReady} busyCheck={busy} /></Suspense>
    </>
  );
}
