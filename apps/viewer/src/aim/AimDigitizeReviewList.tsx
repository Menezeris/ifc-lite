/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Zoznam návrhov na kontrolu (AIM D-292, Samuel 17 Dec: "neviem, ako potvrdiť 32 návrhov"). Tlačidlo na lište
 * Digitalizácie otvorí zoznam všetkých návrhov strany: najprv miestnosti, potom prvky, každý s tým, čo je (číslo
 * a názov miestnosti, trieda prvku) a istotou. Klik na riadok ho vyberie a výkres ho zvýrazní; pri každom je
 * Potvrdiť a Zamietnuť a hore Potvrdiť všetky a Zamietnuť všetky (s otázkou). Prvky sú v skupinách podľa triedy a
 * označenia (D-292 krok 7: všetky dvere DD02 jedným klikom). Pod návrhom, ktorý kontrola AI označila, je jej dôvod.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ListChecks, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { decideMany, select, useAimDigitize } from './aimDigitize.js';
import { confidenceBand, type DigitizeCandidate } from './digitizePlan.js';
import { candidateText, checkReason, elementGroups, reviewGroups } from './digitizeReview.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';
import { popoverBox, type PopoverBox } from './fixedPopover.js';

const PANEL_PX = 320;

const BAND_DOT = { low: 'bg-red-500', medium: 'bg-amber-500', high: 'bg-green-600' } as const;

export function AimDigitizeReviewList() {
  const { t } = useTranslation();
  const layers = useAimDigitize((s) => s.layers);
  const page = useAimDigitize((s) => s.page);
  const selected = useAimDigitize((s) => s.selected);
  const busy = useAimDigitize((s) => s.busy);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<PopoverBox | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const at = e.target as Node;
      if (box.current?.contains(at) || panel.current?.contains(at)) return;
      setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  // Samuel 24 Dec: inside the bar the list was cut off; it is drawn over the window, under the button
  useLayoutEffect(() => {
    if (!open) return;
    const follow = () => {
      const r = box.current?.getBoundingClientRect();
      if (r) setPlace(popoverBox(r, PANEL_PX, { width: window.innerWidth, height: window.innerHeight }));
    };
    follow();
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, true);
    return () => {
      window.removeEventListener('resize', follow);
      window.removeEventListener('scroll', follow, true);
    };
  }, [open]);

  const groups = layers ? reviewGroups(layers.candidates, page) : { rooms: [], elements: [] };
  const all = [...groups.rooms, ...groups.elements];

  const bulk = (action: 'confirm' | 'reject') => {
    const ask = action === 'confirm' ? 'aimFork.digitize.list.confirmAllAsk' : 'aimFork.digitize.list.rejectAllAsk';
    if (all.length === 0 || !window.confirm(t(ask, { count: all.length }))) return;
    void decideMany(all.map((c) => c.id), action);
  };

  const row = (c: DigitizeCandidate) => {
    const why = checkReason(c, t);
    return (
      <li
        key={c.id}
        className={`rounded px-1.5 py-1 ${c.id === selected ? 'bg-primary/15' : 'hover:bg-muted'}`}
        data-aim-digitize-list-row={c.id}
      >
        <div className="flex items-center gap-1.5">
          <span className={`size-2 shrink-0 rounded-full ${BAND_DOT[confidenceBand(c.confidence)]}`} aria-hidden />
          <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => select(c.id)} title={why ? `${candidateText(c, t)}\n${why}` : candidateText(c, t)}>
            {candidateText(c, t)}
          </button>
          <button type="button" disabled={busy} onClick={() => void decideMany([c.id], 'confirm')} title={t('aimFork.digitize.confirm')} aria-label={`${t('aimFork.digitize.confirm')} ${candidateText(c, t)}`} className="rounded p-0.5 text-green-700 hover:bg-green-600/15 disabled:opacity-40">
            <Check className="size-3.5" aria-hidden />
          </button>
          <button type="button" disabled={busy} onClick={() => void decideMany([c.id], 'reject')} title={t('aimFork.digitize.reject')} aria-label={`${t('aimFork.digitize.reject')} ${candidateText(c, t)}`} className="rounded p-0.5 text-destructive hover:bg-destructive/15 disabled:opacity-40">
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
        {why && (
          <p className={`pl-3.5 text-2xs ${c.ai_check?.verdict === 'wrong' ? 'text-destructive' : 'text-amber-700'}`} data-aim-digitize-check={c.ai_check?.verdict}>
            {why}
          </p>
        )}
      </li>
    );
  };

  return (
    <div ref={box} className="relative shrink-0 self-center">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} title={t('aimFork.digitize.list.hint')} className={docButtonClass(open ? 'on' : 'idle')} data-aim-digitize-list>
        <ListChecks className={DOC_ICON} aria-hidden />
        {t('aimFork.digitize.list.label', { count: all.length })}
      </button>
      {open && place && createPortal(
        <div
          ref={panel}
          style={{ position: 'fixed', top: place.top, bottom: place.bottom, left: place.left, maxHeight: place.maxHeight, width: PANEL_PX }}
          className="z-[1000] flex flex-col rounded-md border bg-popover text-xs shadow-lg"
          role="dialog"
          aria-label={t('aimFork.digitize.list.hint')}
          data-aim-digitize-list-panel
        >
          <div className="flex flex-wrap items-center gap-1 border-b p-2">
            <button type="button" disabled={busy || all.length === 0} onClick={() => bulk('confirm')} className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-primary-foreground disabled:opacity-40" data-aim-digitize-confirm-all>
              <Check className="size-3.5" aria-hidden />
              {t('aimFork.digitize.list.confirmAll', { count: all.length })}
            </button>
            <button type="button" disabled={busy || all.length === 0} onClick={() => bulk('reject')} className="inline-flex items-center gap-1 rounded border px-2 py-1 disabled:opacity-40" data-aim-digitize-reject-all>
              <X className="size-3.5" aria-hidden />
              {t('aimFork.digitize.list.rejectAll')}
            </button>
            {busy && <span className="text-muted-foreground">{t('aimFork.digitize.list.working')}</span>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1">
            {all.length === 0 && <p className="p-2 text-muted-foreground">{t('aimFork.digitize.list.empty')}</p>}
            {groups.rooms.length > 0 && (
              <>
                <p className="px-1.5 pt-1 font-medium">{t('aimFork.digitize.list.rooms', { count: groups.rooms.length })}</p>
                <ul>{groups.rooms.map(row)}</ul>
              </>
            )}
            {groups.elements.length > 0 && (
              <>
                <p className="px-1.5 pt-2 font-medium">{t('aimFork.digitize.list.elements', { count: groups.elements.length })}</p>
                {elementGroups(groups.elements).map((g) => (
                  <div key={g.key} data-aim-digitize-group={g.key}>
                    {g.items.length > 1 && (
                      <div className="flex items-center gap-1 px-1.5 pt-1 text-muted-foreground">
                        <span className="min-w-0 flex-1 truncate">{g.text} ({g.items.length})</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void decideMany(g.items.map((c) => c.id), 'confirm')}
                          title={t('aimFork.digitize.list.confirmGroupHint')}
                          className="inline-flex items-center gap-0.5 rounded px-1 text-green-700 hover:bg-green-600/15 disabled:opacity-40"
                          data-aim-digitize-confirm-group={g.key}
                        >
                          <Check className="size-3.5" aria-hidden />
                          {t('aimFork.digitize.list.confirmGroup', { count: g.items.length })}
                        </button>
                      </div>
                    )}
                    <ul>{g.items.map(row)}</ul>
                  </div>
                ))}
              </>
            )}
          </div>
          <p className="border-t p-2 text-2xs text-muted-foreground">{t('aimFork.digitize.list.note')}</p>
        </div>,
        document.body,
      )}
    </div>
  );
}
