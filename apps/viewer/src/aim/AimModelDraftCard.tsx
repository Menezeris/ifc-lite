/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The card of a draft of the AI (AIM D-480): approve the place, return it with a note, or cancel it; exact numbers for
 * the place, and in plain words what is going on while the element is made.
 */

import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Crosshair, ExternalLink, Loader2, MessageSquareText, Sparkles, X } from 'lucide-react';

import { type TranslationKey, useTranslation } from '@/i18n';
import { canCancel, carried, type DraftPart, gripOf, isOpen, type ModelDraft, normalTurn, stays, turned } from './modelDraft.js';
import { closeDraft, decide, place, useModelDrafts } from './modelDraftsStore.js';

const NOTE_MAX = 1000;
const BUTTON = 'inline-flex items-center gap-1 rounded border px-2 py-1 font-medium disabled:opacity-40';
const APPROVE = `${BUTTON} border-green-600/40 bg-green-600/10 text-green-800 hover:bg-green-600/20 dark:text-green-300`;
const RETURN = `${BUTTON} border-amber-600/40 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300`;
const PLAIN = `${BUTTON} border-border hover:bg-muted`;

function says(draft: ModelDraft, removes: boolean, still: boolean): TranslationKey {
  if (!draft.can_decide && isOpen(draft)) return 'aimFork.drafts.onlyLook';
  switch (draft.status) {
    case 'returned': return 'aimFork.drafts.returned';
    case 'approved': return 'aimFork.drafts.approved';
    case 'building': return 'aimFork.drafts.building';
    case 'done': return draft.confirm_url ? 'aimFork.drafts.confirm' : 'aimFork.drafts.done';
    case 'failed': return 'aimFork.drafts.failed';
    default: return removes ? 'aimFork.drafts.hintRemove' : still ? 'aimFork.drafts.hintFixed' : 'aimFork.drafts.hint';
  }
}

/** A number written into the field counts when the person leaves it or presses Enter. */
function Field({ label, value, disabled, onCommit }: { label: string; value: number; disabled: boolean; onCommit: (v: number) => void }) {
  const shown = String(Math.round(value * 100) / 100);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const v = Number(text.replace(',', '.'));
    if (text.trim() !== '' && Number.isFinite(v) && text !== shown) onCommit(v);
    else setText(shown);
  };
  return (
    <label className="grid gap-0.5">
      <span className="text-2xs text-muted-foreground">{label}</span>
      <input
        value={text}
        inputMode="decimal"
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
        className="w-full rounded border border-border bg-background px-1.5 py-1 tabular-nums disabled:opacity-60"
      />
    </label>
  );
}

export function AimModelDraftCard({ draft, parts, held, drafts, movable, onShow }: {
  draft: ModelDraft; parts: DraftPart[]; held: DraftPart[]; drafts: readonly ModelDraft[]; movable: boolean; onShow: () => void;
}) {
  const { t } = useTranslation();
  const { part, busy, problem } = useModelDrafts();
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => setNote(null), [draft.id, draft.status]);

  const index = drafts.findIndex((d) => d.id === draft.id);
  const go = (by: number) => useModelDrafts.setState({ selected: drafts[(index + by + drafts.length) % drafts.length].id, part: null });
  const removes = parts.every((p) => p.removes);
  const carriedParts = parts.filter((p) => !stays(p));
  const grip = gripOf(held.length > 0 ? held : parts);
  const ids = new Set(held.map((p) => p.id));
  const put = (next: DraftPart[]) => { place(draft.id, next); decide(draft, 'move'); };
  const along = (axis: 0 | 1 | 2) => (v: number) => {
    const by: [number, number, number] = [0, 0, 0];
    by[axis] = v - grip.at[axis];
    put(carried(parts, ids, by));
  };
  const deciding = draft.can_decide && isOpen(draft);
  const working = draft.status === 'building' || busy !== null;

  return (
    <div
      role="dialog"
      aria-label={t('aimFork.drafts.title')}
      data-aim-draft-card={draft.status}
      className="pointer-events-auto absolute bottom-10 left-1/2 w-[27rem] max-w-[94%] -translate-x-1/2 space-y-2 rounded-lg border border-border bg-background p-3 text-xs text-foreground shadow-lg"
    >
      <div className="flex items-center gap-1.5">
        {working ? <Loader2 className="size-3.5 shrink-0 animate-spin text-blue-600" aria-hidden /> : <Sparkles className="size-3.5 shrink-0 text-blue-600" aria-hidden />}
        <p className="min-w-0 flex-1 truncate font-semibold" title={`${draft.name} (${draft.by})`}>{t('aimFork.drafts.title')}: {draft.name}</p>
        {drafts.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t('aimFork.drafts.previous')} className="rounded p-0.5 hover:bg-muted"><ChevronLeft className="size-3.5" aria-hidden /></button>
            <span className="tabular-nums text-muted-foreground">{index + 1}/{drafts.length}</span>
            <button type="button" onClick={() => go(1)} aria-label={t('aimFork.drafts.next')} className="rounded p-0.5 hover:bg-muted"><ChevronRight className="size-3.5" aria-hidden /></button>
          </>
        )}
        <button type="button" onClick={onShow} title={t('aimFork.drafts.show')} aria-label={t('aimFork.drafts.show')} className="rounded p-0.5 hover:bg-muted"><Crosshair className="size-3.5" aria-hidden /></button>
        {!isOpen(draft) && (
          <button type="button" onClick={() => closeDraft(draft.id)} aria-label={t('aimFork.drafts.close')} className="rounded p-0.5 hover:bg-muted"><X className="size-3.5" aria-hidden /></button>
        )}
      </div>
      {draft.note && <p>{draft.note}</p>}
      <p role="status" className="text-muted-foreground" data-aim-draft-says>
        {t(says(draft, removes, carriedParts.length === 0))}{draft.status === 'returned' && draft.comment ? ` "${draft.comment}"` : ''}
      </p>
      {draft.error && draft.status === 'failed' && <p className="text-destructive">{draft.error}</p>}
      {problem && <p className="text-destructive" data-aim-draft-problem>{t(problem === 'draft_changed' ? 'aimFork.drafts.changed' : 'aimFork.drafts.problem')}</p>}
      {deciding && carriedParts.length > 1 && (
        <select
          value={part ?? ''}
          aria-label={t('aimFork.drafts.what')}
          onChange={(e) => useModelDrafts.setState({ part: e.target.value || null })}
          className="w-full rounded border border-border bg-background px-1.5 py-1"
        >
          <option value="">{t('aimFork.drafts.whole')}</option>
          {carriedParts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      {deciding && held.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          <Field label="X (m)" value={grip.at[0]} disabled={!movable} onCommit={along(0)} />
          <Field label="Y (m)" value={grip.at[1]} disabled={!movable} onCommit={along(1)} />
          <Field label={t('aimFork.drafts.bottom')} value={grip.at[2]} disabled={!movable} onCommit={along(2)} />
          <Field
            label={t('aimFork.drafts.turn')}
            value={held[0].turn}
            disabled={!movable || !held.every((p) => p.can_turn)}
            onCommit={(v) => put(turned(parts, ids, [grip.at[0], grip.at[1]], normalTurn(v) - held[0].turn))}
          />
        </div>
      )}
      {draft.can_decide && note === null && canCancel(draft) && (
        <div className="flex flex-wrap gap-2">
          {deciding && (
            <>
              <button type="button" disabled={busy !== null} onClick={() => decide(draft, 'approve')} className={APPROVE} data-aim-draft-approve>
                <Check className="size-3.5" aria-hidden />{t(removes ? 'aimFork.drafts.approveRemove' : draft.status === 'failed' ? 'aimFork.drafts.again' : 'aimFork.drafts.approve')}
              </button>
              <button type="button" disabled={busy !== null} onClick={() => setNote('')} className={RETURN} data-aim-draft-return>
                <MessageSquareText className="size-3.5" aria-hidden />{t('aimFork.drafts.return')}
              </button>
            </>
          )}
          <button type="button" disabled={busy !== null} onClick={() => decide(draft, 'cancel')} className={PLAIN} data-aim-draft-cancel>
            <X className="size-3.5" aria-hidden />{t('aimFork.drafts.cancel')}
          </button>
        </div>
      )}
      {note !== null && deciding && (
        <div className="space-y-2">
          <textarea
            value={note}
            maxLength={NOTE_MAX}
            rows={3}
            autoFocus
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('aimFork.drafts.notePlaceholder')}
            aria-label={t('aimFork.drafts.return')}
            className="w-full resize-y rounded border border-border bg-background p-1.5"
          />
          <div className="flex gap-2">
            <button type="button" disabled={busy !== null || !note.trim()} onClick={() => decide(draft, 'return', note.trim())} className={RETURN} data-aim-draft-send>{t('aimFork.drafts.send')}</button>
            <button type="button" onClick={() => setNote(null)} className={PLAIN}>{t('aimFork.drafts.back')}</button>
          </div>
        </div>
      )}
      {draft.confirm_url && (
        <a href={draft.confirm_url} target="_blank" rel="noreferrer" className={PLAIN}><ExternalLink className="size-3.5" aria-hidden />{t('aimFork.drafts.openConfirm')}</a>
      )}
    </div>
  );
}
