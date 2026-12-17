/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Lišta "Digitalizácia" na záložke výkresu v hostiteľovi AIM (D-292 F1). Ukáže sa len pri dokumente, ktorý AIM
 * pozná ako digitalizovaný výkres (`sheet`). Zapnutá kreslí návrhy na výkres (AimDigitizeLayer), ukazuje počet,
 * Potvrdiť (Enter), Zamietnuť (Delete), Ďalší (Tab) a stav rozpracovaného modelu. Klávesy platia, len kým je lišta
 * zapnutá a fokus nie je v poli na písanie; zachytia sa skôr ako skratky vieweru.
 */

import { useEffect, useRef } from 'react';
import { Check, ChevronRight, MousePointer2, PenLine, Plug, ScanLine, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useAimPanelStore } from './aimPanelStore';
import { decide, probeSheet, setActive, step, toggleDigitize, useAimDigitize } from './aimDigitize.js';
import { ELEMENT_PALETTE, nodeOfGuid, reviewOrder } from './digitizePlan.js';
import { finishRoom, setElementKey, setSceneSelect, setTool, undoPoint } from './aimDigitizeEdit.js';
import { selectedGuid, selectGuidIn3d } from './digitizeScene.js';
import { useViewerStore } from '@/store';
import { DOC_ICON, docButtonClass } from './docToolbar.js';
import { AimDigitizeSheetMeta } from './AimDigitizeSheetMeta.js';
import { AimDigitizeValues } from './AimDigitizeValues.js';
import { AimDigitizeCalibrate } from './AimDigitizeCalibrate.js';
import { AimDigitizeReviewList } from './AimDigitizeReviewList.js';
import { drawsOn } from './sheetMeta.js';

const WIP_KEY = {
  none: 'aimFork.digitize.wip.none',
  building: 'aimFork.digitize.wip.building',
  review: 'aimFork.digitize.wip.review',
  failed: 'aimFork.digitize.wip.failed',
  ready: 'aimFork.digitize.wip.ready',
} as const;

const drawable = (st: { meta: { confirmed: boolean; storeyId: string | null; sheetType: string } | null; calibrated: number[]; page: number }) =>
  !!st.meta?.confirmed && !!st.meta.storeyId && drawsOn(st.meta.sheetType) && st.calibrated.includes(st.page);

const typing = (el: Element | null) =>
  !!el && ((el as HTMLElement).isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export function AimDigitizeBar({ docId }: { docId: string }) {
  const { t } = useTranslation();
  const embedded = useAimPanelStore((s) => s.embedded);
  const known = useAimDigitize((s) => s.sheets[docId]);
  const active = useAimDigitize((s) => s.activeDoc === docId);
  const layers = useAimDigitize((s) => s.layers);
  const page = useAimDigitize((s) => s.page);
  const selected = useAimDigitize((s) => s.selected);
  const busy = useAimDigitize((s) => s.busy);
  const error = useAimDigitize((s) => s.error);
  const wip = useAimDigitize((s) => s.wip);
  const tool = useAimDigitize((s) => s.tool);
  const elementKey = useAimDigitize((s) => s.elementKey);
  const drafting = useAimDigitize((s) => !!s.draft);
  const canDraw = useAimDigitize(drawable);
  const notPlan = useAimDigitize((st) => !!st.meta && !drawsOn(st.meta.sheetType));
  const blocked = notPlan ? 'aimFork.digitize.needPlan' : 'aimFork.digitize.needStorey';
  const selectedEntity = useViewerStore((s) => s.selectedEntity);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!active) return;
    setSceneSelect((guid) => void selectGuidIn3d(guid));
    return () => setSceneSelect(null);
  }, [active]);

  // 3D -> výkres (F2): prvok vybraný v 3D zvýrazní svoj uzol na výkrese, ak ho výkres má.
  useEffect(() => {
    if (!active) return;
    const st = useAimDigitize.getState();
    const node = st.layers ? nodeOfGuid(st.layers.nodes, selectedGuid()) : null;
    if (node && node.id !== st.selectedNode) useAimDigitize.setState({ selectedNode: node.id, selected: null });
  }, [active, selectedEntity, layers]);

  useEffect(() => {
    if (embedded) void probeSheet(docId);
  }, [embedded, docId]);

  // Another tab in front: the bar of the old drawing goes off (one drawing at a time).
  useEffect(() => () => {
    if (useAimDigitize.getState().activeDoc === docId) setActive(null);
  }, [docId]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (typing(document.activeElement) || e.ctrlKey || e.metaKey || e.altKey) return;
      const st = useAimDigitize.getState();
      if (st.draft && e.key === 'Enter') void finishRoom();
      else if (st.draft && e.key === 'Backspace') undoPoint();
      else if (e.key === 'Tab') step(e.shiftKey ? -1 : 1);
      else if (e.key === 'Enter') void decide('confirm');
      else if (e.key === 'Delete' || e.key === 'Backspace') void decide('reject');
      else if ((e.key === 'r' || e.key === 'R') && drawable(st)) setTool('room');
      else if (e.key === 'v' || e.key === 'V') setTool('select');
      else if (ELEMENT_PALETTE.some((p) => p.key === e.key) && drawable(st)) setElementKey(e.key);
      else if (e.key === 'k' || e.key === 'K') setTool('calibrate');
      else if (e.key === 'Escape') {
        if (st.draft || st.tool !== 'select') setTool('select');
        else toggleDigitize();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active]);

  if (!embedded || known?.kind !== 'sheet') return null;
  const left = layers ? reviewOrder(layers.candidates, page).length : null;

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        aria-pressed={active}
        onClick={() => toggleDigitize(docId)}
        title={t('aimFork.digitize.hint')}
        className={docButtonClass(active ? 'on' : 'idle')}
        data-aim-digitize-toggle
      >
        <ScanLine className={DOC_ICON} aria-hidden />
        {t('aimFork.digitize.label')}
      </button>
      {active && (
        <>
          <AimDigitizeValues anchor={toggleRef} />
          <span className="mx-1 shrink-0 self-center text-2xs text-muted-foreground" data-aim-digitize-left>
            {left === null ? t('aimFork.digitize.loading') : t('aimFork.digitize.left', { count: left })}
          </span>
          <AimDigitizeReviewList />
          <button type="button" disabled={!selected || busy} onClick={() => void decide('confirm')} title={t('aimFork.digitize.confirmHint')} className={docButtonClass('idle')} data-aim-digitize-confirm>
            <Check className={DOC_ICON} aria-hidden />
            {t('aimFork.digitize.confirm')}
          </button>
          <button type="button" disabled={!selected || busy} onClick={() => void decide('reject')} title={t('aimFork.digitize.rejectHint')} className={docButtonClass('idle')} data-aim-digitize-reject>
            <X className={DOC_ICON} aria-hidden />
            {t('aimFork.digitize.reject')}
          </button>
          <button type="button" disabled={!left} onClick={() => step(1)} title={t('aimFork.digitize.nextHint')} className={docButtonClass('idle')} data-aim-digitize-next>
            <ChevronRight className={DOC_ICON} aria-hidden />
            {t('aimFork.digitize.next')}
          </button>
          <span className="mx-1 my-1.5 w-px shrink-0 self-stretch bg-border" aria-hidden />
          <AimDigitizeSheetMeta />
          <AimDigitizeCalibrate />
          <button type="button" aria-pressed={tool === 'select'} onClick={() => setTool('select')} title={t('aimFork.digitize.toolSelectHint')} className={docButtonClass(tool === 'select' ? 'on' : 'idle')} data-aim-digitize-tool="select">
            <MousePointer2 className={DOC_ICON} aria-hidden />
            {t('aimFork.digitize.toolSelect')}
          </button>
          <button type="button" aria-pressed={tool === 'room'} disabled={!canDraw} onClick={() => setTool('room')} title={t(canDraw ? 'aimFork.digitize.toolRoomHint' : blocked)} className={docButtonClass(tool === 'room' ? 'on' : 'idle')} data-aim-digitize-tool="room">
            <PenLine className={DOC_ICON} aria-hidden />
            {drafting ? t('aimFork.digitize.toolRoomDrafting') : t('aimFork.digitize.toolRoom')}
          </button>
          <button type="button" aria-pressed={tool === 'element'} disabled={!canDraw} onClick={() => setElementKey(elementKey)} title={t(canDraw ? 'aimFork.digitize.toolElementHint' : blocked)} className={docButtonClass(tool === 'element' ? 'on' : 'idle')} data-aim-digitize-tool="element">
            <Plug className={DOC_ICON} aria-hidden />
            {t('aimFork.digitize.toolElement')}
          </button>
          <select
            value={elementKey}
            onChange={(e) => setElementKey(e.target.value)}
            aria-label={t('aimFork.digitize.elementType')}
            className="mx-1 my-0.5 shrink-0 self-center rounded border bg-background px-1 py-0.5 text-2xs"
            data-aim-digitize-element-type
          >
            {ELEMENT_PALETTE.map((p) => (
              <option key={p.key} value={p.key}>{`${p.key} ${p.object_type ?? p.ifc_type.replace(/^Ifc/, '')}`}</option>
            ))}
          </select>
          <span className="mx-1 shrink-0 self-center text-2xs text-muted-foreground" data-aim-digitize-wip={wip}>
            {t(WIP_KEY[wip])}
          </span>
          {error && <span className="mx-1 shrink-0 self-center text-2xs text-destructive" role="alert">{error}</span>}
        </>
      )}
    </>
  );
}
