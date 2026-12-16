/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Drawing actions on the document tab itself, before its close cross (Samuel 16 Dec): after "Podlažie v 3D" the 3D
 * tab is in front and the document bar is gone, so the actions a user wants while looking at the model live on the
 * tab, which stays visible: "Podklad v 3D" (switch the placed drawing on and off as a 3D underlay, the same session
 * state as the underlay list's eye) and "Rez podľa výkresu" (a real horizontal section 1 m above the storey the
 * drawing is calibrated to, drawingCut.ts). Icon buttons with tooltips, so the tab keeps room for its full name.
 * Rendered by AimViewTabsBar for document tabs; nothing for a drawing that is not placed.
 */

import { Layers, Scissors } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { usePlacedSectionStoreys } from '@/hooks/usePlacementCoordinateInfo';
import { sectionAxisRange } from '@/lib/section/section-distance';
import { cn } from '@/lib/utils';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { underlayOn } from './underlaysPlan.js';
import { calibratedStorey, drawingCutPosition } from './drawingCut.js';
import { activate } from './viewTabsApply.js';
import { TAB_3D } from './viewTabsPlan.js';

const ICON_BTN = 'flex size-5 shrink-0 items-center justify-center rounded border border-transparent transition-colors';
const IDLE = 'text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground';
const ON = 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200';

/** How many action buttons a document tab shows (the bar sizes the tab with it). */
export function docTabActionCount(placement: { plane?: unknown; storeyGuid?: string } | null | undefined): number {
  if (!placement) return 0;
  return placement.plane || !placement.storeyGuid ? 1 : 2;
}

export function AimDocTabActions({ docId }: { docId: string }) {
  const { t } = useTranslation();
  const placement = useViewerStore((s) => s.underlayDrawings.get(docId)?.placement ?? null);
  const on = useAimUnderlays3d((s) => !s.hidden && underlayOn(s.overrides[docId]));
  const { storeyOptions } = useFloorplanView();
  const { placed } = usePlacedSectionStoreys();
  if (!placement) return null;
  const storey = calibratedStorey(placement, storeyOptions);

  const cut = () => {
    if (!storey) return;
    const range = sectionAxisRange(placed?.shiftedBounds ?? null, 'down');
    const s = useViewerStore.getState();
    s.setSectionPlaneAxis('down');
    s.setSectionPlanePosition(range ? drawingCutPosition(storey.info.elevation, range) : 50);
    s.setActiveTool('section', 'programmatic');
    activate(TAB_3D.id);
  };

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
      {storey && (
        <button
          type="button"
          aria-label={t('aimFork.docBar.cut')}
          title={t('aimFork.docBar.cutHint', { storey: storey.name })}
          onClick={(e) => {
            e.stopPropagation();
            cut();
          }}
          className={cn(ICON_BTN, IDLE)}
          data-aim-doc-tab-cut
        >
          <Scissors className="size-3" aria-hidden />
        </button>
      )}
    </span>
  );
}
