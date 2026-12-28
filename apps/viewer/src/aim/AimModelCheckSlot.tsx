/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The right column while the check of a model is open (AIM D-405): the list in place of Properties, or the properties of a clicked element with the way
 * back on top; the list stays mounted, so it keeps its place. With the check closed it is Properties and nothing else.
 */

import { lazy, Suspense, type ReactNode } from 'react';
import { ArrowLeft, ClipboardCheck } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { checkCount, checkRests, checkShown, checkWorks, numbered, useModelCheck, withModelCheck, type CheckWaiting } from './aimModelCheckStore.js';
import { modelTitle } from './aimModelName.js';

const AimModelCheckPanel = lazy(() => import('./AimModelCheckPanel.js').then((m) => ({ default: m.AimModelCheckPanel })));
const AimCheckRemark = lazy(() => import('./AimCheckRemark.js').then((m) => ({ default: m.AimCheckRemark })));
const AimCheckRemarkMany = lazy(() => import('./AimCheckRemark.js').then((m) => ({ default: m.AimCheckRemarkMany })));

export function AimModelCheckSlot({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const open = useModelCheck((s) => s.open);
  const element = useModelCheck((s) => s.view === 'element');
  const n = useModelCheck((s) => questionNumber(s));
  if (!open) return children;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div hidden={element} className="min-h-0 flex-1">
        <Suspense fallback={null}><AimModelCheckPanel /></Suspense>
      </div>
      {element && (
        <>
          <button type="button" onClick={() => void withModelCheck((m) => m.backToList())} data-aim-check-back
            className="flex min-h-9 shrink-0 items-center gap-1.5 border-b border-border bg-active-surface px-3 text-sm font-medium text-active">
            <ArrowLeft className="size-4" aria-hidden />
            {n > 0 ? t('aimFork.check.backTo', { n }) : t('aimFork.check.back')}
          </button>
          <div className="min-h-0 flex-1">{children}</div>
        </>
      )}
    </div>
  );
}

function questionNumber({ question, packageId, packages }: ReturnType<typeof useModelCheck.getState>): number {
  const run = packageId && question ? packages[packageId]?.runs[0] : undefined;
  return (run && numbered(run).find((q) => q.id === question)?.n) || 0;
}

/** "Pripomienka pre agenta" under the name of the element, or over a selection of several, only where the agent has a model. */
export function AimCheckRemarkSlot({ many = false }: { many?: boolean }) {
  const waits = useModelCheck((s) => s.waits.length > 0);
  return waits ? <Suspense fallback={null}>{many ? <AimCheckRemarkMany /> : <AimCheckRemark />}</Suspense> : null;
}

/** The title of the phone's sheet while it shows the list; null = the panel's own title. */
export function useCheckTitle(panelId: string | null): string | null {
  const { t } = useTranslation();
  const list = useModelCheck((s) => s.open && s.view === 'list');
  return list && panelId === 'properties' ? t('aimFork.check.title') : null;
}

/** The check in the phone's list of panels. */
export function AimCheckMobileEntry({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const check = useCheckButton();
  if (!check) return null;
  return (
    <li className="border-b border-border/70">
      <button type="button" data-aim-check-mobile className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-sm touch-manipulation active:bg-muted"
        onClick={() => { onOpen(); void withModelCheck((m) => (check.active ? m.backToList() : m.openCheck())); }}>
        <ClipboardCheck className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        {checkLabel(t, check)}
      </button>
    </li>
  );
}

export function checkLabel(t: ReturnType<typeof useTranslation>['t'], { open, works }: { open: number; works: boolean }): string {
  if (works) return t('aimFork.check.buttonWorks');
  return open > 0 ? `${t('aimFork.check.button')} (${open})` : t('aimFork.check.button');
}

/** What the number on the button counts and of which model, for the pointer over it (AIM D-458). */
export function useCheckHint(): string {
  const { t } = useTranslation();
  const waits = useModelCheck((s) => s.waits);
  const current = useModelCheck((s) => s.current);
  const shown = checkShown(waits);
  const chosen = shown.find((w) => w.package_id === current);
  const counted = (w: CheckWaiting) => `${modelTitle(t, w)} - ${checkWorks(w) ? t('aimFork.check.statusWorks') : t(w.status === 'approved' ? 'aimFork.check.openLeft' : 'aimFork.check.statusOpen', { count: checkCount(w) })}`;
  const others = shown.filter((w) => w !== chosen && (checkWorks(w) || checkCount(w) > 0)).map(counted).join('; ');
  return [
    chosen || others ? `${t('aimFork.check.title')}.` : `${t('aimFork.check.buttonHint')}.`,
    chosen ? `${t('aimFork.check.hintChosen')} ${counted(chosen).replace(/\.$/u, '')}.` : '',
    others ? `${t(chosen ? 'aimFork.check.hintOthers' : 'aimFork.check.hintSum')} ${others.replace(/\.$/u, '')}.` : '',
  ].filter(Boolean).join(' ');
}

/** What the ribbon button says: of the chosen model, without one of all together (AIM D-458); null = the host has nothing behind it. `runs` = the agent has a run in the project, without one it leads to the page (AIM D-419). */
export function useCheckButton(): { open: number; works: boolean; active: boolean; runs: boolean } | null {
  const waits = useModelCheck((s) => s.waits);
  const active = useModelCheck((s) => s.open);
  const page = useModelCheck((s) => s.page);
  const current = useModelCheck((s) => s.current);
  const shown = checkShown(waits);
  if (shown.length === 0 && !active && !page) return null;
  const chosen = shown.filter((w) => w.package_id === current);
  const told = chosen.length > 0 ? chosen : shown;
  const busy = told.filter((w) => !checkRests(w));
  return { open: told.filter((w) => !checkWorks(w)).reduce((sum, w) => sum + checkCount(w), 0), works: busy.length > 0 && busy.every(checkWorks), active, runs: waits.length > 0 };
}
