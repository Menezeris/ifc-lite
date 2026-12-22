/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Samuel 20 Dec (release 6 feedback 23): Accept / Reject for the AI proposals among the selected elements, at the top
 * of the Properties panel; with several selected, "Accept selected (N)". What decides is in proposalReview.ts.
 * Standalone (non-embedded) mode and a selection without proposals render nothing.
 */

import { useEffect, useMemo } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { useAimPanelStore } from './aimPanelStore';
import { decideProposals, loadProposals, passportModelsKey, selectedProposals, useProposalReview } from './proposalReview.js';

export function AimProposalCard() {
  const { t } = useTranslation();
  const embedded = useAimPanelStore((s) => s.embedded);
  const selectedEntity = useViewerStore((s) => s.selectedEntity);
  const selectedIds = useViewerStore((s) => s.selectedEntityIds);
  const selectedSet = useViewerStore((s) => s.selectedEntitiesSet);
  const models = useViewerStore((s) => s.models);
  const decided = useProposalReview((s) => s.decided);
  const busy = useProposalReview((s) => s.busy);
  const error = useProposalReview((s) => s.error);
  const lastDone = useProposalReview((s) => s.lastDone);

  const open = useProposalReview((s) => s.open);
  const drawn = embedded ? passportModelsKey(models) : '';
  useEffect(() => {
    if (drawn) void loadProposals();
  }, [drawn]);

  const list = useMemo(
    () => (drawn ? selectedProposals(open, decided) : []),
    [drawn, open, selectedEntity, selectedIds, selectedSet, models, decided],
  );
  if (!embedded || (list.length === 0 && !error && !(busy || lastDone > 0))) return null;
  if (list.length === 0) {
    return (
      <div className="mx-3 my-2 border border-primary/30 bg-primary/5 p-2 text-xs" data-aim-proposal-card="done">
        {error ? <span className="text-destructive">{error}</span> : t('aimFork.proposal.done', { count: lastDone })}
      </div>
    );
  }
  const many = list.length > 1;
  const conf = !many ? list[0].confidence : null;
  return (
    <div className="mx-3 my-2 grid gap-2 border-2 border-amber-500/40 bg-amber-500/5 p-2.5 text-xs" data-aim-proposal-card title={t('aimFork.proposal.hint')}>
      <div className="flex items-center gap-2">
        <Sparkles className="size-3.5 shrink-0 text-amber-600" aria-hidden />
        <span className="font-bold text-zinc-900 dark:text-zinc-100">{t('aimFork.proposal.title')}</span>
        {conf !== null && <span className="text-zinc-500">{t('aimFork.proposal.confidence', { value: conf })}</span>}
      </div>
      <p className="text-zinc-600 dark:text-zinc-400">{t('aimFork.proposal.hint')}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void decideProposals(list, 'confirm')}
          className="inline-flex items-center gap-1 rounded border border-green-600/40 bg-green-600/10 px-2 py-1 font-medium text-green-800 hover:bg-green-600/20 disabled:opacity-40 dark:text-green-300"
          data-aim-proposal-accept
        >
          <Check className="size-3.5" aria-hidden />
          {many ? t('aimFork.proposal.acceptMany', { count: list.length }) : t('aimFork.proposal.accept')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void decideProposals(list, 'reject')}
          className="inline-flex items-center gap-1 rounded border border-destructive/40 bg-destructive/10 px-2 py-1 font-medium text-destructive hover:bg-destructive/20 disabled:opacity-40"
          data-aim-proposal-reject
        >
          <X className="size-3.5" aria-hidden />
          {many ? t('aimFork.proposal.rejectMany', { count: list.length }) : t('aimFork.proposal.reject')}
        </button>
      </div>
      {error && <p className="text-destructive">{error}</p>}
    </div>
  );
}
