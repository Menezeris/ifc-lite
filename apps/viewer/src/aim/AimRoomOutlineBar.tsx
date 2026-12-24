/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
/** What the chosen room is and what was changed on its outline (AIM D-321 step 2), over the top of the drawing, so that choosing a room does not move it. */

import { RotateCcw, Save, Undo2, X } from 'lucide-react';
import { formatLocaleNumber, useTranslation } from '@/i18n';
import { useAimDigitize } from './aimDigitize.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';
import { crossesItself, ringArea } from './roomOutline.js';
import { canSave, computedOutline, dropOutline, saveOutline, undoOutline, useRoomOutline } from './roomOutlineEdit.js';
import { useRoomsEdit } from './roomsEdit.js';

const ORIGIN = { computed: 'aimFork.outline.computed', shaped: 'aimFork.outline.shaped', drawn: 'aimFork.outline.drawn' } as const;

export function AimRoomOutlineBar({ docId }: { docId: string }) {
  const { t, locale } = useTranslation();
  const { room, steps, ring, busy, error } = useRoomOutline();
  const page = useAimDigitize((s) => s.page);
  const walls = useRoomsEdit((s) => s.edit?.view === 'sheet');
  if (!room || room.documentId !== docId || room.page !== page || walls) return null;
  const m2 = (v: number) => formatLocaleNumber(locale, v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const area = room.scale ? m2(ringArea(ring) * room.scale) : null;
  const changed = steps.length > 0;
  const crossed = crossesItself(ring);
  return (
    <div className="relative h-0 min-w-0 basis-full" data-aim-room-outline-bar>
      <div className="absolute left-0 top-0 z-30 max-w-[calc(100%-9rem)] rounded-br border-b border-r border-t bg-white/95 px-2 text-xs text-zinc-700">
        <div className="flex h-8 items-center gap-1.5 overflow-x-auto overflow-y-hidden [&>*]:shrink-0">
          <strong className="font-medium">{room.name || t('aimFork.outline.room')}</strong>
          {area ? <span className="tabular-nums" data-aim-outline-area>{room.printedM2 ? t('aimFork.outline.areaOf', { area, printed: m2(room.printedM2) }) : t('aimFork.outline.area', { area })}</span> : null}
          <span className={room.origin === 'computed' && !changed ? 'text-zinc-500' : 'text-purple-700'}>{t(changed ? 'aimFork.outline.changed' : ORIGIN[room.origin])}</span>
          {changed ? (
            <>
              <button type="button" disabled={busy} onClick={undoOutline} title="Ctrl+Z" className={docButtonClass('idle')} data-aim-outline-undo>
                <Undo2 className={DOC_ICON} aria-hidden />
                {t('aimFork.outline.undo')}
              </button>
              <button type="button" disabled={busy} onClick={dropOutline} title="Esc" className={docButtonClass('idle')} data-aim-outline-cancel>
                <X className={DOC_ICON} aria-hidden />
                {t('aimFork.outline.cancel')}
              </button>
              {room.nodeId ? (
                <button type="button" disabled={busy || !canSave({ steps, ring })} onClick={() => void saveOutline()} title="Ctrl+Enter" className={docButtonClass('on')} data-aim-outline-save>
                  <Save className={DOC_ICON} aria-hidden />
                  {t(busy ? 'aimFork.outline.saving' : 'aimFork.outline.save')}
                </button>
              ) : <span>{t('aimFork.outline.withConfirm')}</span>}
            </>
          ) : room.origin === 'shaped' ? (
            <button type="button" disabled={busy} onClick={() => void computedOutline()} title={t('aimFork.outline.resetHint')} className={docButtonClass('idle')} data-aim-outline-reset>
              <RotateCcw className={DOC_ICON} aria-hidden />
              {t('aimFork.outline.reset')}
            </button>
          ) : null}
        </div>
        <p className={`h-5 truncate ${error || crossed ? 'text-destructive' : 'text-zinc-500'}`} role={error || crossed ? 'alert' : undefined}>
          {error ?? t(crossed ? 'aimFork.outline.crossed' : 'aimFork.outline.hint')}
        </p>
      </div>
    </div>
  );
}
