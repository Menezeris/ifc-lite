/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { useEffect, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { AimRealityPanel } from './AimRealityPanel.js';
import { useModelCheck } from './aimModelCheckStore.js';
import { withChange, withReality } from './realityLoad.js';
import { useReality } from './realityLayerStore.js';

/** The right column while the layer is shown: its list, or the properties of an element clicked meanwhile with the way back on top. */
export function AimRealityColumn({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const element = useReality((s) => s.element);
  useEffect(() => {
    const offElement = useViewerStore.subscribe((now, was) => {
      if (now.selectedEntity === was.selectedEntity && now.selectedEntitiesSet === was.selectedEntitiesSet) return;
      // while a change is being written the click offers the element for it
      if (useReality.getState().form) void withChange((m) => m.offerPicked());
      else if (now.selectedEntity && now.selectedEntity !== was.selectedEntity) useReality.setState({ element: true });
    });
    // the check of a model opened from the ribbon takes the column
    const offCheck = useModelCheck.subscribe((now, was) => {
      if (now.open && !was.open) void withReality((m) => m.hideLayer());
    });
    return () => { offElement(); offCheck(); };
  }, []);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div hidden={element} className="min-h-0 flex-1"><AimRealityPanel /></div>
      {element && (
        <>
          <button type="button" onClick={() => useReality.setState({ element: false })} data-aim-reality-back
            className="flex min-h-9 shrink-0 items-center gap-1.5 border-b border-border bg-active-surface px-3 text-sm font-medium text-active">
            <ArrowLeft className="size-4" aria-hidden />
            {t('aimFork.reality.back')}
          </button>
          <div className="min-h-0 flex-1">{children}</div>
        </>
      )}
    </div>
  );
}
