/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Lišta "Digitalizácia" na záložke výkresu v hostiteľovi AIM (D-292 F1). Ukáže sa len pri dokumente, ktorý AIM
 * pozná ako digitalizovaný výkres (`sheet`). Zapnutá kreslí návrhy na výkres (AimDigitizeLayer), ukazuje počet,
 * Potvrdiť (Enter), Zamietnuť (Delete), Ďalší (Tab) a stav rozpracovaného modelu. Klávesy platia, len kým je lišta
 * zapnutá a fokus nie je v poli na písanie; zachytia sa skôr ako skratky vieweru.
 */

import { useEffect } from 'react';
import { Check, ChevronRight, ScanLine, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useAimPanelStore } from './aimPanelStore';
import { decide, probeSheet, setActive, step, useAimDigitize } from './aimDigitize.js';
import { reviewOrder } from './digitizePlan.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';

const WIP_KEY = {
  none: 'aimFork.digitize.wip.none',
  building: 'aimFork.digitize.wip.building',
  review: 'aimFork.digitize.wip.review',
  failed: 'aimFork.digitize.wip.failed',
  ready: 'aimFork.digitize.wip.ready',
} as const;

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
      if (e.key === 'Tab') step(e.shiftKey ? -1 : 1);
      else if (e.key === 'Enter') void decide('confirm');
      else if (e.key === 'Delete' || e.key === 'Backspace') void decide('reject');
      else if (e.key === 'Escape') setActive(null);
      else return;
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
        type="button"
        aria-pressed={active}
        onClick={() => setActive(active ? null : docId)}
        title={t('aimFork.digitize.hint')}
        className={docButtonClass(active ? 'on' : 'idle')}
        data-aim-digitize-toggle
      >
        <ScanLine className={DOC_ICON} aria-hidden />
        {t('aimFork.digitize.label')}
      </button>
      {active && (
        <>
          <span className="mx-1 shrink-0 self-center text-2xs text-muted-foreground" data-aim-digitize-left>
            {left === null ? t('aimFork.digitize.loading') : t('aimFork.digitize.left', { count: left })}
          </span>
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
          <span className="mx-1 shrink-0 self-center text-2xs text-muted-foreground" data-aim-digitize-wip={wip}>
            {t(WIP_KEY[wip])}
          </span>
          {error && <span className="mx-1 shrink-0 self-center text-2xs text-destructive" role="alert">{error}</span>}
        </>
      )}
    </>
  );
}
