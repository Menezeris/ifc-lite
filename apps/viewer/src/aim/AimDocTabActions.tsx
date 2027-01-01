/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What a drawing's tab tells and switches, the same in front and behind (AIM D-488, Samuel 1 Jan): it lies under the
 * model (the same session state as its tick in the list of underlays), and "Moja poloha" shows on it. Green = on.
 * Nothing for a drawing that is not placed; a section has no position. Rendered by AimViewTabsBar for document tabs.
 */

import { Layers, LocateFixed } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { cn } from '@/lib/utils';
import { switchPlanPosition } from './AimPlanPositionToggle.js';
import { useAimPlanPosition } from './aimPlanPosition.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { underlayOn } from './underlaysPlan.js';

const ICON_BTN = 'flex size-5 shrink-0 items-center justify-center rounded border border-transparent transition-colors';
const IDLE = 'text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground';
const ON = 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200';

/** How many action buttons a document tab shows (the bar sizes the tab with it). */
export function docTabActionCount(placement: { plane?: unknown } | null | undefined): number {
  if (!placement) return 0;
  return placement.plane ? 1 : 2;
}

export function AimDocTabActions({ docId }: { docId: string }) {
  const { t } = useTranslation();
  const placement = useViewerStore((s) => s.underlayDrawings.get(docId)?.placement ?? null);
  const on = useAimUnderlays3d((s) => !s.hidden && underlayOn(s.overrides[docId]));
  const position = useAimPlanPosition((s) => s.enabled);
  if (!placement) return null;

  return (
    <span className="flex shrink-0 items-center gap-0.5" data-aim-doc-tab-actions>
      <button
        type="button"
        aria-pressed={on}
        aria-label={t('aimFork.docBar.underlay')}
        title={t(on ? 'aimFork.docBar.underlayOffHint' : 'aimFork.docBar.underlayOnHint')}
        onClick={(e) => {
          e.stopPropagation();
          useAimUnderlays3d.getState().setUnderlayOn(docId, !on);
        }}
        className={cn(ICON_BTN, on ? ON : IDLE)}
        data-aim-doc-tab-underlay
      >
        <Layers className="size-3" aria-hidden />
      </button>
      {!placement.plane && (
        <button
          type="button"
          role="switch"
          aria-checked={position}
          aria-label={t('aimFork.planPosition.label')}
          title={t('aimFork.planPosition.hint')}
          onClick={(e) => {
            e.stopPropagation();
            switchPlanPosition(docId);
          }}
          className={cn(ICON_BTN, position ? ON : IDLE)}
          data-aim-doc-tab-position
        >
          <LocateFixed className="size-3" aria-hidden />
        </button>
      )}
    </span>
  );
}
