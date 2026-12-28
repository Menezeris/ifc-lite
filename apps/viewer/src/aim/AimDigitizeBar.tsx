/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Digitalizácia" v hostiteľovi AIM (D-292 F1). Platí len pri dokumente, ktorý AIM pozná ako digitalizovaný výkres
 * (`sheet`). Zapnutá kreslí návrhy na výkres (AimDigitizeLayer), ukazuje počet, Potvrdiť (Enter), Zamietnuť
 * (Delete), Ďalší (Tab) a stav rozpracovaného modelu. Klávesy platia, len kým je režim zapnutý a fokus nie je v poli
 * na písanie; zachytia sa skôr ako skratky vieweru.
 *
 * Samuel 17 Dec: ovládanie je vlastná skupina na karte AIM pásu (AimDigitizeControls v DocumentsRibbonTab), nie v
 * lište dokumentu. Lišta dokumentu drží len správanie výkresu (AimDigitizeDocHooks): zistí, či je to výkres
 * Digitalizácie, zapne režim, prepne pás na kartu AIM a zapne podklad výkresu v 3D, aby boli vidieť návrhy aj ich
 * 3D náhľad. Na mobile (bez pásu) ostáva ovládanie v lište dokumentu.
 *
 * AIM D-444: on a drawing of a package the agent builds there are no tools by hand, only the choice of the drawing (AimAgentDrawing).
 */

import { useEffect, useRef, type RefObject } from 'react';
import { Check, ChevronRight, MousePointer2, PenLine, Plug, ScanLine, Wrench, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useAimPanelStore } from './aimPanelStore';
import { activateIfSheet, agentPackageOf, decide, probeSheet, setActive, setAnswerFields, step, toggleDigitize, useAimDigitize } from './aimDigitize.js';
import { candidateOfNode, ELEMENT_PALETTE, isProposedNode, nodeOfGuid, reviewOrder } from './digitizePlan.js';
import { finishRoom, setElementKey, setSceneSelect, setTool, undoPoint } from './aimDigitizeEdit.js';
import { selectedGuid, selectGuidIn3d } from './digitizeScene.js';
import { useReality } from './realityLayerStore.js';
import { useViewerStore } from '@/store';
import { DOC_ICON, docButtonClass } from './docToolbar.js';
import { AimDigitizeSheetMeta } from './AimDigitizeSheetMeta.js';
import { AimDigitizeValues } from './AimDigitizeValues.js';
import { AimDigitizeCalibrate } from './AimDigitizeCalibrate.js';
import { AimDigitizeReviewList } from './AimDigitizeReviewList.js';
import { AimDigitizeSheetPicker } from './AimDigitizeSheetPicker.js';
import { AimRoomOutlineBar } from './AimRoomOutlineBar.js';
import { outlineForAnswer, outlineKey } from './roomOutlineEdit.js';
import { AimSheetWallsBar } from './AimSheetWallsBar.js';
import { useRoomsEdit } from './roomsEdit.js';
import { drawsOn } from './sheetMeta.js';
import { useAimUnderlays3d } from './aimUnderlays3d.js';
import { ifcClassName } from './ifcClassName.js';

const WIP_KEY = {
  none: 'aimFork.digitize.wip.none',
  building: 'aimFork.digitize.wip.building',
  review: 'aimFork.digitize.wip.review',
  failed: 'aimFork.digitize.wip.failed',
  ready: 'aimFork.digitize.wip.ready',
} as const;

const drawable = (st: { meta: { confirmed: boolean; storeyId: string | null; sheetType: string } | null; calibrated: number[]; page: number }) =>
  !!st.meta?.confirmed && !!st.meta.storeyId && drawsOn(st.meta.sheetType) && st.calibrated.includes(st.page);

/** The sheet waits for its storey, confirmation or scale: nothing can be drawn or reviewed in place before that. */
const needsTools = (st: { meta: { confirmed: boolean } | null; calibrated: number[]; page: number }) =>
  !!st.meta && (!st.meta.confirmed || !st.calibrated.includes(st.page));

setAnswerFields(outlineForAnswer);

const typing = (el: Element | null) =>
  !!el && ((el as HTMLElement).isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export function AimDigitizeBar({ docId }: { docId: string }) {
  const isMobile = useViewerStore((s) => s.isMobile);
  const agent = useAimDigitize((s) => agentPackageOf(s.sheets[docId]) !== null);
  useDigitizeDoc(docId);
  return (
    <>
      {isMobile ? agent ? <AimDigitizeSheetPicker docId={docId} /> : <AimDigitizeControls docId={docId} /> : null}
      <AimSheetWallsBar docId={docId} />
      <AimRoomOutlineBar docId={docId} />
    </>
  );
}

/** Správanie výkresu Digitalizácie, kým je jeho záložka otvorená (bez ovládania). */
function useDigitizeDoc(docId: string) {
  const embedded = useAimPanelStore((s) => s.embedded);
  const active = useAimDigitize((s) => s.activeDoc === docId);
  const layers = useAimDigitize((s) => s.layers);
  const selectedEntity = useViewerStore((s) => s.selectedEntity);
  const placed = useViewerStore((s) => !!s.underlayDrawings.get(docId)?.placement);

  useEffect(() => {
    if (!active) return;
    setSceneSelect((guid) => void selectGuidIn3d(guid));
    return () => setSceneSelect(null);
  }, [active]);

  // Samuel 17 Dec: zapnutá Digitalizácia je skupina na karte AIM, tak sa karta ukáže sama.
  useEffect(() => {
    if (!active) return;
    const s = useViewerStore.getState();
    if (!s.isMobile && s.ribbonTab !== 'documents') s.setRibbonTab('documents');
  }, [active]);

  // Samuel 17 Dec: nakalibrovaný výkres je v režime Digitalizácie aj podkladom v 3D (len v tejto relácii, D-133),
  // inak 3D náhľad návrhov (AimProposalGhostLayer) nemá kam kresliť. Vypnúť ho dá človek okom podkladu.
  useEffect(() => {
    if (active && placed) useAimUnderlays3d.getState().setUnderlayOn(docId, true);
  }, [active, placed, docId]);

  // 3D -> výkres (F2): prvok vybraný v 3D zvýrazní svoj uzol na výkrese, ak ho výkres má.
  useEffect(() => {
    if (!active) return;
    const st = useAimDigitize.getState();
    const node = st.layers ? nodeOfGuid(st.layers.nodes, selectedGuid()) : null;
    // a proposal in the model selects its candidate, so Enter / Delete accept or reject it (feedback 23)
    const cand = node && st.layers && isProposedNode(node) ? candidateOfNode(st.layers.candidates, node.id) : null;
    if (cand) {
      if (cand.id !== st.selected) useAimDigitize.setState({ selected: cand.id, selectedNode: null });
    } else if (node && node.id !== st.selectedNode) useAimDigitize.setState({ selectedNode: node.id, selected: null });
  }, [active, selectedEntity, layers]);

  useEffect(() => {
    if (embedded) void probeSheet(docId).then(() => activateIfSheet(docId));
  }, [embedded, docId]);

  // Samuel 20 Dec (proposals not visible): the 3D tab in front unmounts this bar, but the drawing's mode must stay on,
  // or the 3D preview of the proposals (AimProposalGhostLayer) has nothing to draw. It goes off only when the
  // drawing's tab is closed (docBridge, DOCUMENT_EVENT closed); another drawing in front takes it over (activateIfSheet).
  useEffect(() => () => {
    const open = useViewerStore.getState().docTabs.some((t) => t.docId === docId);
    if (!open && useAimDigitize.getState().activeDoc === docId) setActive(null);
  }, [docId]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (typing(document.activeElement)) return;
      // the keys belong to the walls while they are corrected over this drawing (D-321)
      if (useRoomsEdit.getState().edit?.view === 'sheet') return;
      // and to the layer Reality while something is drawn into it (D-413)
      if (useReality.getState().tool || useReality.getState().draft) return;
      if (outlineKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const st = useAimDigitize.getState();
      // a proposal whose outline was changed is accepted with Ctrl+Enter (roomOutlineEdit.ts outlineKey)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === 'Enter' && st.selected) return void decide('confirm');
      if (e.ctrlKey || e.metaKey || e.altKey) return;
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
}

/**
 * Ovládanie Digitalizácie výkresu `docId`: prepínač a, kým je režim zapnutý, počet, zoznam návrhov, Potvrdiť,
 * Zamietnuť, Ďalší, údaje výkresu, kalibrácia, nástroje a stav modelu. `ribbon` = v skupine karty AIM: prepínač je
 * veľké tlačidlo skupiny, tu sa nekreslí, a ovládanie sa zalomí do dvoch riadkov.
 */
export function AimDigitizeControls({ docId, ribbon = false }: { docId: string; ribbon?: boolean }) {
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
  const wallsOpen = useRoomsEdit((s) => s.edit?.view === 'sheet' && s.edit.documentId === docId);
  // Without the ribbon (a drawing beside a page, a phone) only what reviewing needs is in sight; the sheet's data, the scale
  // and the drawing tools wait under "Nástroje" (UI audit 24 Dec: up to five rows of controls above the drawing). They
  // open by themselves for a sheet that is not placed or calibrated yet, and while a tool is in use.
  const toolsOpen = useAimDigitize((s) => s.toolsOpen);
  const unready = useAimDigitize(needsTools);
  const showTools = tool !== 'select' || (toolsOpen ?? unready);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  if (!embedded || known?.kind !== 'sheet') return null;
  const left = layers ? reviewOrder(layers.candidates, page).length : null;

  const anchor: RefObject<HTMLElement | null> = ribbon ? anchorRef : toggleRef;
  // Two parts: reviewing the AI's proposals, and the sheet's scale with the drawing tools. In the ribbon each is one row
  // that never wraps (Samuel 22 Dec: the wrapped group grew to four rows and the ribbon cut off the top and bottom).
  // While the walls are corrected over the drawing, only the model's state stays: the keys belong to the walls then, and
  // a second set of tools with its own "Vybrať" took up to three rows above the drawing in Split.
  const state = (
    <>
      <span className="mx-1 shrink-0 self-center whitespace-nowrap text-2xs text-muted-foreground" data-aim-digitize-wip={wip}>
        {t(WIP_KEY[wip])}
      </span>
      {error && <span className="mx-1 shrink-0 self-center whitespace-nowrap text-2xs text-destructive" role="alert">{error}</span>}
    </>
  );
  const review = active && !wallsOpen ? (
    <>
      <AimDigitizeSheetPicker />
      <AimDigitizeValues anchor={anchor} />
      {left === null && (
        <span className="mx-1 shrink-0 self-center text-2xs text-muted-foreground">{t('aimFork.digitize.loading')}</span>
      )}
      <AimDigitizeReviewList />
      <button type="button" disabled={!selected || busy} onClick={() => void decide('confirm')} title={t(left === 0 ? 'aimFork.digitize.nothingOnPage' : 'aimFork.digitize.confirmHint')} className={docButtonClass('idle')} data-aim-digitize-confirm>
        <Check className={DOC_ICON} aria-hidden />
        {t('aimFork.digitize.confirm')}
      </button>
      <button type="button" disabled={!selected || busy} onClick={() => void decide('reject')} title={t(left === 0 ? 'aimFork.digitize.nothingOnPage' : 'aimFork.digitize.rejectHint')} className={docButtonClass('idle')} data-aim-digitize-reject>
        <X className={DOC_ICON} aria-hidden />
        {t('aimFork.digitize.reject')}
      </button>
      <button type="button" disabled={!left} onClick={() => step(1)} title={t(left === 0 ? 'aimFork.digitize.nothingOnPage' : 'aimFork.digitize.nextHint')} className={docButtonClass('idle')} data-aim-digitize-next>
        <ChevronRight className={DOC_ICON} aria-hidden />
        {t('aimFork.digitize.next')}
      </button>
      {state}
    </>
  ) : null;
  const tools = active && !wallsOpen ? (
    <>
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
          <option key={p.key} value={p.key}>{`${p.key} ${ifcClassName(p.object_type ? `Ifc${p.object_type}` : p.ifc_type, t)}`}</option>
        ))}
      </select>
    </>
  ) : null;

  if (ribbon) {
    // Two rows of 24 px fill the 48 px band exactly; the band scrolls sideways when the pane is narrow (Split), so
    // every tool stays reachable instead of being cut off.
    const row = 'flex h-6 flex-nowrap items-center gap-x-0.5 [&>*]:my-0';
    return active ? (
      <div ref={anchorRef} className="flex w-max flex-col justify-center self-stretch" data-aim-digitize-ribbon>
        <div className={row} data-aim-digitize-row="review">{review ?? state}</div>
        {tools && <div className={row} data-aim-digitize-row="tools">{tools}</div>}
      </div>
    ) : null;
  }
  const controls = review ? (
    <>
      {review}
      <button
        type="button"
        aria-expanded={showTools}
        onClick={() => {
          if (showTools && tool !== 'select') setTool('select');
          useAimDigitize.setState({ toolsOpen: !showTools });
        }}
        title={t('aimFork.digitize.toolsHint')}
        className={docButtonClass(showTools ? 'on' : 'idle')}
        data-aim-digitize-tools
      >
        <Wrench className={DOC_ICON} aria-hidden />
        {t('aimFork.digitize.tools')}
      </button>
      {showTools ? (
        <>
          <span className="mx-1 my-1.5 w-px shrink-0 self-stretch bg-border" aria-hidden />
          {tools}
        </>
      ) : null}
    </>
  ) : active ? state : null;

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
      {controls}
    </>
  );
}
