/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The 3D | 2D switch above the model (AIM D-477). In 2D the storey, the look and the calibrated drawing of the storey
 * stand beside it. A storey picked in the tree moves the plan to it.
 */

import { useEffect, useRef } from 'react';
import { useFloorplanView } from '@/hooks/useFloorplanView';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useViewerStore } from '@/store';
import { docTabId } from './viewTabsPlan.js';
import { useAimViewTabs } from './viewTabsStore.js';
import { activate, setLayout, splitWithDrawing, storeyDrawingDoc } from './viewTabsApply.js';
import { isSceneTab } from './viewTabsLayout.js';
import { elementStorey, enterPlan, fitPlan, leavePlan, pickedStorey, planStorey, setPlanPdf, setPlanStoreys, storeyPlanPdf } from './plan2d.js';
import { PLAN_LOOKS, usePlan2d, type PlanDrawingState, type PlanLook } from './plan2dStore.js';

const SELECT = 'h-6 max-w-40 rounded border bg-background px-1 text-2xs text-muted-foreground';
const warn = (issue: string) => console.warn('[aim-plan-2d]', issue);

type PdfPlace = 'off' | 'under' | 'beside';
/** States of the clean drawing the person should know about. */
const NOTES: Partial<Record<PlanDrawingState, 'working' | 'tooBig' | 'failed'>> = { working: 'working', 'too-big': 'tooBig', failed: 'failed' };

export function AimPlan2dBar() {
  const { t } = useTranslation();
  const { storeyOptions: storeys } = useFloorplanView();
  const { storey, look, drawing, pdfUnder } = usePlan2d();
  const editing = useViewerStore((s) => s.workspaceMode === 'model');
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
  const tabs = useAimViewTabs((s) => s.tabs);
  const activeId = useAimViewTabs((s) => s.activeId);
  const sceneId = useAimViewTabs((s) => s.sceneId);
  const under = storey ? storeyPlanPdf(storey) : null;
  const doc = storey ? storeyDrawingDoc(storey.guid) ?? under : null;
  const beside = doc !== null && layout !== 'single' && tiles.includes(docTabId(doc));
  const place: PdfPlace = beside ? 'beside' : pdfUnder ? 'under' : 'off';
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
  const setPlace = (next: PdfPlace) => {
    if (!storey || next === place) return;
    // The canvas has its new width a moment after the tiles.
    const refit = () => { setTimeout(() => fitPlan(), 150); };
    if (place === 'beside') void Promise.resolve(setLayout('single', [], warn)).then(refit);
    if (place === 'under') setPlanPdf(false);
    if (next === 'under') setPlanPdf(true);
    if (next === 'beside' && doc) void splitWithDrawing(storey.guid, warn, doc).then(refit);
  };

  // A row of the page picked on another storey is not in this plan (check 31 Dec, 23): the bar says where it is.
  const elsewhere = storey && selected !== null ? elementStorey(storeys) : null;
  const away = elsewhere && elsewhere.guid !== storey?.guid ? elsewhere : null;

  if (storeys.length === 0) return null;
  const open2d = () => {
    const target = planStorey(storeys);
    if (target && !enterPlan(target, { fromTree: true })) warn('the height range of the model is not known yet');
  };
  // A document tab over the whole window hides the model: neither switch is lit, a click brings the model back first
  // (check 31 Dec, 25).
  const covered = layout === 'single' && !isSceneTab(tabs.find((x) => x.id === activeId));
  const side = (on: boolean, label: '3D' | '2D', title: string, onClick: () => void) => (
    <button
      type="button"
      aria-pressed={on && !covered}
      title={title}
      disabled={editing}
      onClick={() => {
        if (covered) activate(sceneId);
        if (!on) onClick();
      }}
      className={cn('h-full px-2 text-2xs disabled:opacity-50', on && !covered ? 'bg-primary font-medium text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
    >
      {label}
    </button>
  );
  const note = storey && look === 'clean' ? NOTES[drawing] : undefined;
  return (
    <>
      {note && <span role="status" className="truncate text-2xs text-muted-foreground">{t(`aimFork.plan2d.${note}`)}</span>}
      {storey && (
        <>
          <select
            aria-label={t('aimFork.plan2d.storey')}
            title={t('aimFork.plan2d.storey')}
            className={SELECT}
            value={storey.guid}
            onChange={(e) => { const next = storeys.find((s) => s.guid === e.target.value); if (next) enterPlan(next); }}
          >
            {storeys.map((s) => <option key={s.key} value={s.guid}>{s.name}</option>)}
          </select>
          <select
            aria-label={t('aimFork.plan2d.look')}
            title={t('aimFork.plan2d.look')}
            className={SELECT}
            value={look}
            onChange={(e) => usePlan2d.setState({ look: e.target.value as PlanLook })}
          >
            {PLAN_LOOKS.map((l) => <option key={l} value={l}>{t(`aimFork.plan2d.look.${l}`)}</option>)}
          </select>
          <select
            aria-label={t('aimFork.plan2d.pdf')}
            title={t(doc ? 'aimFork.plan2d.pdf' : 'aimFork.plan2d.noPdf')}
            className={SELECT}
            value={place}
            disabled={!doc}
            onChange={(e) => setPlace(e.target.value as PdfPlace)}
          >
            <option value="off">{t('aimFork.plan2d.pdf.off')}</option>
            <option value="under" disabled={!under}>{t(under ? 'aimFork.plan2d.pdf.under' : 'aimFork.plan2d.pdf.notCalibrated')}</option>
            <option value="beside">{t('aimFork.plan2d.pdf.beside')}</option>
          </select>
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
      )}
      <div role="group" aria-label={t('aimFork.plan2d.switch')} className="flex h-6 shrink-0 items-stretch overflow-hidden rounded border" data-testid="aim-plan-2d">
        {side(storey === null, '3D', t('aimFork.plan2d.to3d'), leavePlan)}
        {side(storey !== null, '2D', t(editing ? 'aimFork.plan2d.editing' : 'aimFork.plan2d.to2d'), open2d)}
      </div>
    </>
  );
}
