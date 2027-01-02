/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The step of Tab for a finger (AIM D-525): "Whole assembly: C3-S.01" over the view while a part is selected. */

import { Group } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { selectWhole, wholeStep } from './selectWhole.js';

export function AimWholeChip() {
  const { t } = useTranslation();
  // Read for the re-render only: the step is computed from the live selection.
  useViewerStore((s) => s.selectedEntity);
  useViewerStore((s) => s.selectedEntitiesSet);
  const step = wholeStep();
  if (!step) return null;
  const store = useViewerStore.getState().models.get(step.ref.modelId)?.ifcDataStore;
  const back = step.ref.expressId === step.part.expressId;
  const type = store?.entities.getTypeName(step.ref.expressId) ?? '';
  const kind = /(System|Circuit)$/.test(type) ? 'aimFork.whole.system' : /(Group|Zone|Asset|Inventory)$/.test(type) ? 'aimFork.whole.group' : 'aimFork.whole.assembly';
  const label = t(back ? 'aimFork.whole.part' : kind);
  const name = back ? '' : store?.entities.getName(step.ref.expressId);
  return (
    <button
      type="button"
      data-testid="aim-whole-chip"
      onClick={() => selectWhole()}
      className="pointer-events-auto absolute bottom-20 left-1/2 z-20 flex min-h-11 max-w-[80%] -translate-x-1/2 items-center gap-2 rounded-full border bg-background/95 px-4 text-sm shadow-sm"
    >
      <Group className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{name ? `${label}: ${name}` : label}</span>
    </button>
  );
}
