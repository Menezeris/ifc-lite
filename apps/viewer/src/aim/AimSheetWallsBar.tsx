/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Upraviť steny" in the bar of a digitized floor plan and, while the walls are edited over it, a row of its own with the
 * tools (AIM D-321). The row stays while a save is followed, so the person sees when the rooms are computed.
 */

import { useEffect, useRef } from 'react';
import { PencilRuler } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { ChosenFilling, SaveSteps, WallActions, WallSays, WallTools } from './AimWallTools.js';
import { AimWallsLastSave } from './AimWallsLastSave.js';
import { reload, useAimDigitize } from './aimDigitize.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';
import { unsavedWalls, useRoomsEdit } from './roomsEdit.js';
import { keptDocument } from './wallDraftKeep.js';
import { useRoomsView } from './roomsView.js';
import { drawsOn } from './sheetMeta.js';
import { openSheetWalls } from './sheetWalls.js';

export function AimSheetWallsBar({ docId }: { docId: string }) {
  const { t } = useTranslation();
  const traced = useAimDigitize((s) => {
    const known = s.sheets[docId];
    if (known?.kind !== 'sheet' || known.agent || known.calibrated.length === 0) return false;
    return s.activeDoc !== docId || !s.meta || drawsOn(s.meta.sheetType);
  });
  const here = useRoomsEdit((s) => s.target?.view === 'sheet' && s.target.documentId === docId);
  const { edit, busy, note, error, progress } = useRoomsEdit();
  const builtAt = useRoomsView((s) => (s.view?.documentId === docId ? s.view.builtAt : null));
  const step = here ? progress?.step : undefined;
  useEffect(() => {
    // the rooms are computed from the new walls: their outlines on the drawing too
    if (step === 'building' || step === 'done') void reload();
  }, [step]);

  // Samuel 24 Dec: changes kept in the tab (the viewer loaded again) open the editor of their drawing by themselves, once
  const reopened = useRef(false);
  useEffect(() => {
    if (reopened.current || !traced || edit || busy || keptDocument() !== docId) return;
    reopened.current = true;
    openSheetWalls(docId);
  }, [traced, edit, busy, docId]);
  useEffect(() => {
    // closing or reloading the page with unsaved walls asks first (the browser's own question)
    const ask = (e: BeforeUnloadEvent) => {
      if (!unsavedWalls()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, []);

  if (!traced && !here) return null;
  const open = here && edit !== null;
  const says = here && (note !== null || error !== null || busy);
  return (
    <>
      {open ? null : (
        <button type="button" disabled={here && busy} onClick={() => openSheetWalls(docId)} title={t('aimFork.rooms.editHint')} className={docButtonClass('idle')} data-aim-sheet-walls>
          <PencilRuler className={DOC_ICON} aria-hidden />
          {t('aimFork.rooms.edit')}
        </button>
      )}
      {open ? (
        // two lines of a fixed height: a row that grew when something was chosen would move the drawing under the pointer;
        // min-w-0, else the bar is as wide as its tools and Uložiť / Zrušiť end past the pane's edge (laptop 24 Dec, H)
        // a narrow pane gives the tools two lines instead of a sideways scroll (laptop 24 Dec, J); the height follows only
        // the width of the pane (container query), never a choice, so the drawing does not move under the pointer;
        // in a narrow pane (about 425 px, laptop 24 Dec, M) the rows grow to fit all tools and the hint wraps, no inner scrollbars
        <div className="@container min-w-0 basis-full border-t bg-white text-xs text-zinc-700" data-aim-sheet-walls-bar="edit">
          <div className="flex h-9 items-center gap-1.5 pr-2 @max-[56rem]:h-auto @max-[56rem]:min-h-16 @max-[56rem]:py-1">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overflow-y-hidden pl-2 [&>*]:shrink-0 @max-[56rem]:flex-wrap @max-[56rem]:content-center @max-[56rem]:gap-y-1 @max-[56rem]:overflow-visible"><WallTools builtAt={builtAt} actions={false} /></div>
            <div className="flex shrink-0 items-center gap-1.5 border-l pl-1.5" data-aim-walls-actions><WallActions builtAt={builtAt} /></div>
          </div>
          <div className="flex h-9 items-center gap-1.5 pb-1 pr-2 @max-[56rem]:h-auto @max-[56rem]:min-h-9">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overflow-y-hidden pl-2 [&>*]:shrink-0 @max-[56rem]:flex-wrap @max-[56rem]:overflow-visible @max-[56rem]:[&>*]:shrink"><ChosenFilling /><WallSays /></div>
            <div className="flex shrink-0 items-center"><AimWallsLastSave builtAt={builtAt} /></div>
          </div>
        </div>
      ) : null}
      {!open && (says || (here && progress)) ? (
        <div className="flex min-w-0 basis-full flex-wrap items-center gap-1.5 border-t bg-white px-2 py-1 text-xs text-zinc-700" data-aim-sheet-walls-bar="view">
          {says ? <WallSays /> : progress ? <SaveSteps progress={progress} /> : null}
        </div>
      ) : null}
    </>
  );
}
