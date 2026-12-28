/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Which model the panel Digitalizácia shows (AIM D-458, Samuel 28 Dec: "netreba to tam niekde aj vyberat alebo aspon vidiet aky je vybrany"): its name on
 * top, under it the choice of all models made from drawings. The ones not in the scene are grey and are loaded by the same click.
 */

import { useState } from 'react';
import { Check, ChevronDown, Download, ExternalLink, LoaderCircle } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { checkRests, firstRun, useModelCheck, type CheckWaiting } from './aimModelCheckStore.js';
import { looksAt, openCheck, openPage } from './aimModelCheck.js';
import { modelNameOf } from './aimModelName.js';
import { dayOf, RunState } from './AimRunState.js';

export const LINK = 'flex min-h-6 items-center gap-1 font-medium text-primary hover:underline';

export function PageLink({ model, label }: { model: string | null; label: string }) {
  return (
    <button type="button" className={LINK} onClick={() => void openPage(model)} data-aim-check-page={model ?? ''}>
      {label}<ExternalLink className="size-3.5" aria-hidden />
    </button>
  );
}

/** A model by its discipline, the package of drawings it was made from behind it: the package itself is no model (AIM D-444). */
function ModelName({ waiting, quiet = false }: { waiting: CheckWaiting; quiet?: boolean }) {
  const { discipline, name } = modelNameOf(useTranslation().t, waiting);
  return (
    <span className="min-w-0 break-words" data-aim-check-name>
      <span className={cn('font-medium', !quiet && 'text-foreground')}>{discipline}</span> <span>{name}</span>
    </span>
  );
}

/** The chosen model; with others in the project a click unfolds them. */
export function ChosenModel({ waiting }: { waiting: CheckWaiting }) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const waits = useModelCheck((s) => s.waits);
  const page = useModelCheck((s) => s.page);
  const label = <span className="text-xs text-muted-foreground">{t('aimFork.check.chosen')}</span>;
  if (waits.length < 2) return <div className="grid gap-0.5 px-3 pt-2" data-aim-check-chosen={waiting.package_id}>{label}<ModelName waiting={waiting} /></div>;
  return (
    <div className="grid gap-1 px-3 pt-2">
      {label}
      <button type="button" aria-expanded={picking} title={t('aimFork.check.choose')} onClick={() => setPicking(!picking)} data-aim-check-chosen={waiting.package_id}
        className="flex min-h-9 w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-left text-sm text-muted-foreground hover:bg-accent">
        <span className="min-w-0 flex-1"><ModelName waiting={waiting} /></span>
        <ChevronDown className={cn('size-4 shrink-0 transition-transform', picking && 'rotate-180')} aria-hidden />
      </button>
      {picking && <div className="max-h-[45vh] overflow-y-auto pt-1"><ModelRows waits={waits} page={page} onPicked={() => setPicking(false)} /></div>}
    </div>
  );
}

/** Nothing is chosen: the models of the project fill the panel, or it says there is none (AIM D-419). */
export function AllModels() {
  const { t } = useTranslation();
  const waits = useModelCheck((s) => s.waits);
  const page = useModelCheck((s) => s.page);
  return (
    <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3">
      {waits.length === 0 ? <p className="text-muted-foreground">{t(page ? 'aimFork.check.noRuns' : 'aimFork.check.nothing')}</p>
        : <><p className="font-medium">{t('aimFork.check.choose')}</p><ModelRows waits={waits} page={page} /></>}
      {page && (
        <div className="grid gap-1 border-t border-border pt-3 text-xs text-muted-foreground">
          <PageLink model={null} label={t('aimFork.check.pageAll')} />
          <p>{t('aimFork.check.pageAllHint')}</p>
        </div>
      )}
    </div>
  );
}

/** The models in the scene first, then the grey ones; among each what works or waits stands before the finished. A first run has no model yet, so it leads to its page. */
function ModelRows({ waits, page, onPicked }: { waits: CheckWaiting[]; page: boolean; onPicked?: () => void }) {
  const { t, locale } = useTranslation();
  const chosen = useModelCheck((s) => s.packageId);
  const loading = useModelCheck((s) => s.loading);
  useModelCheck((s) => s.scene);
  const rows = waits.map((w) => ({ w, there: !firstRun(w) && looksAt(w) }))
    .sort((a, b) => Number(b.there) - Number(a.there) || Number(checkRests(a.w)) - Number(checkRests(b.w)));
  return (
    <ul className="grid gap-2">
      {rows.map(({ w, there }) => {
        const first = firstRun(w);
        const pick = () => { onPicked?.(); if (!first && w.package_id === chosen && there) return; void (first ? openPage(w.model) : openCheck(w.package_id)); };
        return (
          <li key={w.id}>
            <button type="button" disabled={first && !page} onClick={pick} aria-current={w.package_id === chosen || undefined} data-aim-check-package={w.package_id} data-aim-check-loaded={there}
              className={cn('flex w-full items-start gap-2 rounded-md border border-border p-2.5 text-left hover:bg-accent', !there && 'bg-muted/40 text-muted-foreground', w.package_id === chosen && 'border-active-border')}>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <ModelName waiting={w} quiet={!there} />
                <span className="text-xs break-words text-muted-foreground"><RunState waiting={w} /></span>
                <span className="text-xs break-words text-muted-foreground">
                  {[`${w.model}.ifc`, dayOf(w.created_at, locale) && t('aimFork.check.runOf', { date: dayOf(w.created_at, locale) })].filter(Boolean).join(', ')}
                </span>
              </span>
              {first ? <ExternalLink className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : <Mark there={there} chosen={w.package_id === chosen} coming={loading === w.package_id} />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Mark({ there, chosen, coming }: { there: boolean; chosen: boolean; coming: boolean }) {
  const { t } = useTranslation();
  if (coming) return <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-primary" aria-label={t('aimFork.check.loading')} />;
  if (!there) return <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary" data-aim-check-load><Download className="size-3.5" aria-hidden />{t('aimFork.check.load')}</span>;
  return chosen ? <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-label={t('aimFork.check.chosen')} /> : null;
}
