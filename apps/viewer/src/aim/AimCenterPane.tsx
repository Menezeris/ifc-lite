/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Obsah panela vedľa 3D (AIM-FORK blok `ViewerLayout.tsx`): karta dokumentu D-075, alebo od D-182 karta
 * knižnice požiadaviek alebo (D-455) fotka, keď je jej záložka aktívna alebo vedľa. Všetky sú lenivé, mimo štartu viewera.
 */

import { lazy, Suspense, useMemo } from 'react';
import { centerLayout, isTiled } from './viewTabsLayout.js';
import { useViewerStore } from '@/store';
import { useAimViewTabs } from './viewTabsStore.js';

const DocumentPane = lazy(() => import('@/components/documents/DocumentPane').then((m) => ({ default: m.DocumentPane })));
const AimPhotoTab = lazy(() => import('./AimPhotoLook.js').then((m) => ({ default: m.AimPhotoTab })));
const AimRequirementsLibrary = lazy(() => import('./AimRequirementsLibrary.js').then((m) => ({ default: m.AimRequirementsLibrary })));

export function AimCenterPane() {
  const tabs = useAimViewTabs((s) => s.tabs);
  const activeId = useAimViewTabs((s) => s.activeId);
  const besideId = useAimViewTabs((s) => s.besideId);
  // Rovnaký vstup ako `useAimCenterPanes` (`isTiled`): pri dlaždiciach (D-157) panel vedľa 3D nie je ani pre knižnicu.
  const tiled = isTiled(useAimViewTabs((s) => s.layout), useViewerStore((s) => s.isMobile));
  const { library, photo } = useMemo(() => centerLayout({ tabs, activeId, besideId }, tiled), [tabs, activeId, besideId, tiled]);
  return (
    <Suspense fallback={null}>
      {library ? <AimRequirementsLibrary /> : photo ? <AimPhotoTab /> : <DocumentPane hideTabs />}
    </Suspense>
  );
}
