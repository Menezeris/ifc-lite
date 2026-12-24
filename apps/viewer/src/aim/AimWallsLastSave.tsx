/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Vrátiť poslednú uloženú úpravu" (AIM D-321 point 10): takes back only the last save of the walls of this drawing. It says
 * whose and from when before it does so, in the same line, so that the drawing under it does not move.
 */

import { useState } from 'react';
import { History } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { BUTTON } from './AimWallTools.js';
import { undoLastSave, useRoomsEdit } from './roomsEdit.js';
import { changesOf } from './wallPlan.js';

function when(at: string, locale: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : d.toLocaleString(locale, { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function AimWallsLastSave({ builtAt }: { builtAt: string | null }) {
  const { t, locale } = useTranslation();
  const { edit, busy } = useRoomsEdit();
  const [asking, setAsking] = useState<string | null>(null);
  const last = edit?.lastSave;
  // the last save stands under what is being drawn now: that is saved or cancelled first
  if (!edit || !last || changesOf(edit.draft).length > 0) return null;
  const time = when(last.at, locale);
  const whose = last.by ? t('aimFork.rooms.lastSaveBy', { time, name: last.by }) : t('aimFork.rooms.lastSave', { time });
  if (asking !== last.id) {
    return (
      <button type="button" className={BUTTON} disabled={busy} title={whose} onClick={() => setAsking(last.id)} data-aim-walls-last-save="ask">
        <History className="size-3.5" aria-hidden />
        {t('aimFork.rooms.undoSave')}
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{whose}</span>
      <button type="button" className={`${BUTTON} border-blue-600 text-blue-700`} disabled={busy} onClick={() => void undoLastSave(builtAt)} data-aim-walls-last-save="yes">
        {t('aimFork.rooms.undoSaveYes')}
      </button>
      <button type="button" className={BUTTON} disabled={busy} onClick={() => setAsking(null)} data-aim-walls-last-save="no">
        {t('aimFork.rooms.undoSaveNo')}
      </button>
    </span>
  );
}
