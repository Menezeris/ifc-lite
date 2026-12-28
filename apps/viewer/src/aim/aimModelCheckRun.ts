/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** What a run says about itself in the check (AIM D-405, D-414, D-411): counts of open points and what a correction would do. Pure reading, no state. */

import { numbered, type CheckHint, type CheckNews, type CheckRun, type CheckVerdict } from './aimModelCheckStore.js';

/** An approved model that is still being written into the project. */
export const writes = (run: CheckRun | undefined) => run?.status === 'approved' && !run.intake?.applied_at && !run.intake?.error;

export const undecided = (run: CheckRun): number => run.questions.filter((q) => !q.answer).length;

/** What would stay open on the approved model (AIM D-414): questions without a yes, and remarks. */
export function openPoints(run: CheckRun): { unanswered: number; later: number; changes: number; all: number } {
  const given = (verdict: CheckVerdict) => run.questions.filter((q) => q.answer?.verdict === verdict).length;
  const parts = { unanswered: undecided(run), later: given('later'), changes: given('fix') + run.remarks.length };
  return { ...parts, all: parts.unanswered + parts.later + parts.changes };
}

/** What the model would take away from the project: only a yes lets such a model in. */
export const isLoss = (q: { code?: string }): boolean => q.code === 'rooms_gone' || q.code === 'elements_gone';

/** Answers and remarks are taken by a model that waits and by an approved one. */
export const takesWords = (run: CheckRun): boolean => run.status === 'review' || (run.status === 'approved' && !writes(run));

export interface Wanted {
  n: number;
  key: string;
  /** The question, or the name of the element; empty = the whole model. */
  about: string;
  text: string;
  /** The requests about the same elements, by their numbers here. */
  same: number[];
  /** What another answer keeps on the same elements. */
  kept: string[];
  unclear: boolean;
}

/**
 * What a correction would do, in the order the agent gets it: the answers to correct, the remarks and what is new in the layer Reality (AIM D-413), with
 * what is worth a look before it is paid for. `say` = the words of a mark in the language of the viewer.
 */
export function wanted(run: CheckRun, news: readonly CheckNews[] = [], say: (news: CheckNews) => string = (n) => n.note): Wanted[] {
  const rows = [
    ...numbered(run).filter((q) => q.answer?.verdict === 'fix').map((q) => ({ key: q.id, about: q.text, text: q.answer?.note ?? '' })),
    ...run.remarks.map((r) => ({ key: r.id, about: r.name ?? '', text: r.text })),
    ...news.map((r, i) => ({ key: `reality:${i}`, about: r.name ?? '', text: say(r) })),
  ].map((row, i) => ({ ...row, n: i + 1 }));
  const hints = run.hints ?? [];
  const numberOf = (id: string) => rows.find((r) => r.key === id)?.n;
  const words = (id: string) => {
    const q = run.questions.find((x) => x.id === id);
    return q ? [q.text, q.answer?.note].filter(Boolean).join(' ') : '';
  };
  return rows.map((row) => {
    const own = hints.filter((h) => h.ids.includes(row.key));
    const others = (kind: CheckHint['kind']) => [...new Set(own.filter((h) => h.kind === kind).flatMap((h) => h.ids))].filter((id) => id !== row.key);
    return {
      ...row,
      same: others('same').map(numberOf).filter((n) => n !== undefined).sort((a, b) => a - b),
      kept: others('kept').map(words).filter(Boolean),
      unclear: own.some((h) => h.kind === 'unclear'),
    };
  });
}

export const doubtful = (row: Wanted): boolean => row.unclear || row.same.length > 0 || row.kept.length > 0;
