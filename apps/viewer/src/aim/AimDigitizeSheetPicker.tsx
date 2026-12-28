/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The drawings of the package in the digitizing bar (Samuel 24 Dec): a list with the number of proposals to check by
 * each, and the previous / next drawing. It opens the drawing in the tab of the open one and switches the digitizing on there; it does
 * not change the type, storey or scale of the open page (those are AimDigitizeSheetMeta).
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { openSheetFromHost, useAimDigitize } from './aimDigitize.js';
import { discardWalls, unsavedWalls, useRoomsEdit } from './roomsEdit.js';
import { changesOf } from './wallPlan.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';
import { neighbourSheet, orderedSheets, replacedTabs, sheetGroup, type PackageSheet } from './packageSheets.js';

const NONE: PackageSheet[] = [];

/** Opens the drawing in the tab of the open one (Samuel 24 Dec: every arrow opened another tab), then its proposals. */
function openSheet(id: string | null, from: string | null): void {
  if (!id || unsavedWalls()) return;
  // the wall editor open over the old drawing without a change goes with its tab
  const walls = useRoomsEdit.getState();
  if (walls.edit && walls.target?.documentId === from) discardWalls();
  const store = useViewerStore.getState();
  store.openDocument(id);
  const after = useViewerStore.getState();
  const tab = after.docTabs.find((t) => t.docId === id);
  if (tab && from && from !== id && after.docTabs.some((t) => t.docId === from)) {
    useViewerStore.setState({ docTabs: replacedTabs(after.docTabs, from, tab), activeDocTabId: id });
    // the host and the bridge learn that the old drawing's tab is gone, as when it is closed by hand
    after.documentEventHandler?.({ docId: from, event: 'closed' });
  }
  void openSheetFromHost(id);
}

/** `docId` = a drawing nothing is digitized on by hand (AIM D-444); without it the one the digitizing is on.
 * `instead` = the drawings of the chosen model while a drawing of another one is open (AIM D-458). */
export function AimDigitizeSheetPicker({ docId, instead }: { docId?: string; instead?: { label: string; drawings: PackageSheet[] } }) {
  const { t } = useTranslation();
  const active = useAimDigitize((st) => st.activeDoc);
  const doc = docId ?? active;
  // changed walls not saved yet: the drawing is not replaced under them (they are saved or cancelled first)
  const walled = useRoomsEdit((st) => !!st.edit && changesOf(st.edit.draft).length > 0);
  const own = useAimDigitize((st) => {
    const known = doc ? st.sheets[doc] : undefined;
    return known?.kind === 'sheet' ? (known.siblings ?? NONE) : NONE;
  });
  const siblings = instead?.drawings ?? own;
  if (siblings.length < (instead ? 1 : 2)) return null;
  const order = orderedSheets(siblings);
  const prev = neighbourSheet(siblings, doc, -1);
  const next = neighbourSheet(siblings, doc, 1);
  const label = (s: PackageSheet) => (s.proposed > 0 ? `${s.name} · ${s.proposed}` : s.name);
  const drawings = order.filter((s) => sheetGroup(s) < 2);
  const documents = order.filter((s) => sheetGroup(s) === 2);
  return (
    <>
      <button type="button" disabled={!prev || walled} onClick={() => openSheet(prev, doc)} title={t(walled ? 'aimFork.digitize.sheetWallsOpen' : 'aimFork.digitize.sheetPrev')} aria-label={t('aimFork.digitize.sheetPrev')} className={docButtonClass('idle')} data-aim-digitize-sheet-prev>
        <ChevronLeft className={DOC_ICON} aria-hidden />
      </button>
      <select
        value={instead ? '' : (doc ?? '')}
        onChange={(e) => openSheet(e.target.value, doc)}
        disabled={walled}
        aria-label={t('aimFork.digitize.sheetPick')}
        title={t(walled ? 'aimFork.digitize.sheetWallsOpen' : 'aimFork.digitize.sheetPick')}
        className="mx-0.5 my-0.5 max-w-56 shrink-0 self-center truncate rounded border bg-background px-1 py-0.5 text-2xs"
        data-aim-digitize-sheet-pick
      >
        {instead && <option value="" disabled>{instead.label}</option>}
        {drawings.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
        {documents.length > 0 && (
          <optgroup label={t('aimFork.digitize.sheetDocuments')}>
            {documents.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
          </optgroup>
        )}
      </select>
      <button type="button" disabled={!next || walled} onClick={() => openSheet(next, doc)} title={t(walled ? 'aimFork.digitize.sheetWallsOpen' : 'aimFork.digitize.sheetNext')} aria-label={t('aimFork.digitize.sheetNext')} className={docButtonClass('idle')} data-aim-digitize-sheet-next>
        <ChevronRight className={DOC_ICON} aria-hidden />
      </button>
    </>
  );
}
