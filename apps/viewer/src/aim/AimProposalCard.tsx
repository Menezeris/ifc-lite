/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Samuel 20 Dec (release 6 feedback 23): Accept / Reject for the AI proposals among the selected elements, at the top
 * of the Properties panel; with several selected, "Accept selected (N)". What decides is in proposalReview.ts.
 * Standalone (non-embedded) mode and a selection without proposals render nothing.
 * Samuel 23 Dec: a third way, "back for rework with a comment": the proposal stays in the model, marked as waiting,
 * and the comment goes to the next AI reading of its drawing (started at the package in the shell, or through MCP).
 */

import { useEffect, useMemo, useState } from 'react';
import { Check, MessageSquareText, Sparkles, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useViewerStore } from '@/store';
import { useAimPanelStore } from './aimPanelStore';
import { useAimDigitize } from './aimDigitize.js';
import type { ModelProposal } from './proposalReview.js';
import { decideProposals, loadProposals, passportModelsKey, reworkProposals, selectedProposals, useProposalReview } from './proposalReview.js';

const REWORK_MAX = 900;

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
  const [writing, setWriting] = useState(false);
  const [comment, setComment] = useState('');
  const drawn = embedded ? passportModelsKey(models) : '';
  useEffect(() => {
    if (drawn) void loadProposals();
  }, [drawn]);

  // 24 Dec: a proposal picked on the drawing (Digitize, Vybrať) shows here too, also one not in the model yet
  const activeDoc = useAimDigitize((s) => s.activeDoc);
  const picked = useAimDigitize((s) => s.selected);
  const layers = useAimDigitize((s) => s.layers);
  const onSheet = useMemo((): ModelProposal | null => {
    const c = activeDoc && picked ? layers?.candidates.find((x) => x.id === picked) : undefined;
    if (!c || c.state !== 'proposed' || decided.has(c.id)) return null;
    const share = typeof c.confidence === 'number' ? Math.round(c.confidence * 100) : 0;
    return {
      candidateId: c.id, documentId: activeDoc!, confidence: share > 0 ? share : null, globalId: 0,
      ...(c.rework_note_id ? { rework: t('aimFork.proposal.reworkWaitingSheet') } : {}),
    };
  }, [activeDoc, picked, layers, decided, t]);
  const inModel = useMemo(
    () => (drawn ? selectedProposals(open, decided) : []),
    [drawn, open, selectedEntity, selectedIds, selectedSet, models, decided],
  );
  const list = inModel.length > 0 || !onSheet ? inModel : [onSheet];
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
  const waiting = list.filter((p) => p.rework);
  const sendRework = async () => {
    if ((await reworkProposals(list, comment)) > 0) {
      setWriting(false);
      setComment('');
    }
  };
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
        <button
          type="button"
          disabled={busy}
          aria-expanded={writing}
          onClick={() => setWriting((w) => !w)}
          className="inline-flex items-center gap-1 rounded border border-amber-600/40 bg-amber-500/10 px-2 py-1 font-medium text-amber-800 hover:bg-amber-500/20 disabled:opacity-40 dark:text-amber-300"
          data-aim-proposal-rework
        >
          <MessageSquareText className="size-3.5" aria-hidden />
          {t('aimFork.proposal.rework')}
        </button>
      </div>
      {writing && (
        <div className="grid gap-1.5" data-aim-proposal-rework-form>
          <textarea
            value={comment}
            maxLength={REWORK_MAX}
            rows={3}
            autoFocus
            onChange={(e) => setComment(e.target.value)}
            placeholder={t('aimFork.proposal.reworkPlaceholder')}
            aria-label={t('aimFork.proposal.rework')}
            className="w-full resize-y rounded border border-zinc-300 bg-white p-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !comment.trim()}
              onClick={() => void sendRework()}
              className="rounded border border-amber-600/50 bg-amber-500/20 px-2 py-1 font-medium text-amber-900 hover:bg-amber-500/30 disabled:opacity-40 dark:text-amber-200"
              data-aim-proposal-rework-send
            >
              {many ? t('aimFork.proposal.reworkSendMany', { count: list.length }) : t('aimFork.proposal.reworkSend')}
            </button>
            <button type="button" onClick={() => setWriting(false)} className="px-1 py-1 text-zinc-600 hover:underline dark:text-zinc-400">
              {t('aimFork.proposal.reworkCancel')}
            </button>
          </div>
          <p className="text-zinc-500">{t('aimFork.proposal.reworkHint')}</p>
        </div>
      )}
      {waiting.length > 0 && (
        <p className="border-l-2 border-amber-500 pl-2 text-zinc-700 dark:text-zinc-300" data-aim-proposal-waiting>
          {many ? t('aimFork.proposal.reworkWaitingMany', { count: waiting.length }) : t('aimFork.proposal.reworkWaiting', { text: waiting[0].rework ?? '' })}
        </p>
      )}
      {error && <p className="text-destructive">{error}</p>}
    </div>
  );
}
