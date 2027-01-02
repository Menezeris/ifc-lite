/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What 2D (AIM D-477) says at the end of the tab bar: the plan being drawn, an element picked on another storey. It also
 * keeps the plan with the rest: a storey picked in the tree moves it, the drawing beside it changes with the storey.
 * The controls themselves are on the tab of the model (`AimModelTab.tsx`, D-488).
 */

import { useEffect, useRef } from 'react';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { docTabId } from './viewTabsPlan.js';
import { useAimViewTabs } from './viewTabsStore.js';
import { setLayout, splitWithDrawing, storeyDrawingDoc } from './viewTabsApply.js';
import { elementStorey, enterPlan, fitPlan, pickedStorey, setPlanStoreys, storeyPlanPdf } from './plan2d.js';
import { usePlan2d, type PlanDrawingState } from './plan2dStore.js';

const warn = (issue: string) => console.warn('[aim-plan-2d]', issue);

/** States of the clean drawing the person should know about. */
const NOTES: Partial<Record<PlanDrawingState, 'working' | 'tooBig' | 'failed'>> = { working: 'working', updating: 'working', 'too-big': 'tooBig', failed: 'failed' };

export function AimPlan2dBar() {
  const { t } = useTranslation();
  const { storeyOptions: storeys } = useFloorplanView();
  const { storey, look, drawing } = usePlan2d();
  useEffect(() => setPlanStoreys(storeys), [storeys]);

  // The tree leads: a storey picked there while 2D is on is the one shown.
  const solo = useViewerStore((s) => s.selectedStoreys);
  const selected = useViewerStore((s) => s.selectedEntityId);
  const seen = useRef({ solo, selected });
  useEffect(() => {
    const changed = seen.current.solo !== solo || seen.current.selected !== selected;
    seen.current = { solo, selected };
    if (!changed || !storey) return;
    const picked = pickedStorey(storeys);
    if (picked && picked.guid !== storey.guid) enterPlan(picked, { fromTree: true });
  }, [solo, selected, storey, storeys]);

  // The drawing beside the plan lives in the tiles (D-157).
  useViewerStore((s) => s.underlayDrawings);
  useViewerStore((s) => s.viewerDocuments);
  const layout = useAimViewTabs((s) => s.layout);
  const tiles = useAimViewTabs((s) => s.tiles);
  const doc = storey ? storeyDrawingDoc(storey.guid) ?? storeyPlanPdf(storey) : null;
  const beside = doc !== null && layout !== 'single' && tiles.includes(docTabId(doc));
  // The drawing beside goes with the storey (check 31 Dec, 22): another storey puts its own drawing in the tile, a storey
  // without one ends the tiles.
  const besideOf = useRef<{ storey: string; doc: string } | null>(null);
  useEffect(() => {
    const last = besideOf.current;
    if (beside && storey && doc) {
      besideOf.current = { storey: storey.guid, doc };
      return;
    }
    if (!last || !storey || last.storey === storey.guid) {
      if (!beside) besideOf.current = null;
      return;
    }
    besideOf.current = null;
    const refit = () => { setTimeout(() => fitPlan(), 150); };
    if (doc) void splitWithDrawing(storey.guid, warn, doc).then(refit);
    else void Promise.resolve(setLayout('single', [], warn)).then(refit);
  }, [beside, storey, doc]);

  // A row of the page picked on another storey is not in this plan (check 31 Dec, 23): the bar says where it is.
  const elsewhere = storey && selected !== null ? elementStorey(storeys) : null;
  const away = elsewhere && elsewhere.guid !== storey?.guid ? elsewhere : null;

  const note = storey && look === 'clean' ? NOTES[drawing] : undefined;
  return (
    <>
      {note && <span role="status" className="truncate text-2xs text-muted-foreground">{t(`aimFork.plan2d.${note}`)}</span>}
      {away && (
        <button
          type="button"
          className="h-6 shrink-0 truncate rounded border px-2 text-2xs text-amber-700 hover:bg-muted dark:text-amber-400"
          onClick={() => enterPlan(away, { fromTree: true })}
          data-testid="aim-plan-2d-elsewhere"
        >
          {t('aimFork.plan2d.elsewhere', { storey: away.name })}
        </button>
      )}
    </>
  );
}
