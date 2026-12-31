/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The drafts of the AI on screen (AIM D-480): what the host sent, what the person is moving, and the way back to the host. */

import { create } from 'zustand';
import { type DraftPart, isOpen, type ModelDraft, type ModelDraftsMessage, readModelDrafts, samePlaces } from './modelDraft.js';

export type DraftDecision = 'move' | 'approve' | 'return' | 'cancel';

interface ModelDraftsState {
  drafts: ModelDraft[];
  selected: string | null;
  /** The part that moves alone; null = the whole draft. */
  part: string | null;
  /** Where the person put the parts, until the host answers with the same place or refuses it. */
  places: { id: string; parts: DraftPart[] } | null;
  busy: DraftDecision | null;
  problem: string | null;
  /** Finished ones the person closed. */
  closed: ReadonlySet<string>;
}

const EMPTY: ModelDraftsState = { drafts: [], selected: null, part: null, places: null, busy: null, problem: null, closed: new Set() };
export const useModelDrafts = create<ModelDraftsState>(() => EMPTY);

let post: ((message: object) => void) | null = null;
export const setModelDraftsPost = (fn: typeof post) => {
  post = fn;
  if (!fn) useModelDrafts.setState(EMPTY, true);
};

/** `AIM_MODEL_DRAFTS` of the host; false = another message. */
export function handleModelDrafts(raw: unknown): boolean {
  if ((raw as { type?: unknown } | null)?.type !== 'AIM_MODEL_DRAFTS') return false;
  const message = readModelDrafts(raw);
  if (message) take(message);
  return true;
}

function take(message: ModelDraftsMessage): void {
  useModelDrafts.setState((s) => {
    const { drafts, problem } = message;
    const now = drafts.find((d) => d.id === s.places?.id);
    // An answer to an older move does not take the shape from the hand of the person; a refusal does.
    const answered = !now || !isOpen(now) || problem?.draftId === now.id || samePlaces(now.parts, s.places?.parts ?? []);
    const known = new Set(s.drafts.map((d) => d.id));
    const fresh = drafts.find((d) => !known.has(d.id) && d.status !== 'done');
    const kept = drafts.some((d) => d.id === s.selected) ? s.selected : null;
    const selected = fresh?.id ?? kept ?? drafts[0]?.id ?? null;
    const changed = problem !== undefined || drafts.find((d) => d.id === s.selected)?.version !== s.drafts.find((d) => d.id === s.selected)?.version;
    return {
      drafts, selected, part: selected === s.selected ? s.part : null, places: answered ? null : s.places,
      busy: changed ? null : s.busy, problem: problem?.code ?? (changed || fresh ? null : s.problem),
    };
  });
}

/** The parts as they stand on screen. */
export const partsOf = (s: Pick<ModelDraftsState, 'places'>, draft: ModelDraft): DraftPart[] => (s.places?.id === draft.id ? s.places.parts : draft.parts);

export const place = (id: string, parts: DraftPart[]) => useModelDrafts.setState({ places: { id, parts }, problem: null });

export function decide(draft: ModelDraft, decision: DraftDecision, comment?: string): void {
  const s = useModelDrafts.getState();
  const parts = partsOf(s, draft).map(({ id, at, turn }) => ({ id, at, turn }));
  useModelDrafts.setState({ busy: decision === 'move' ? null : decision, problem: null });
  post?.({
    source: 'aim-bridge', type: 'MODEL_DRAFT_DECIDE', draftId: draft.id, version: draft.version, decision,
    ...(decision === 'move' || decision === 'approve' ? { parts } : {}), ...(comment !== undefined ? { comment } : {}),
  });
}

export const closeDraft = (id: string) => useModelDrafts.setState((s) => {
  const closed = new Set(s.closed).add(id);
  return { closed, selected: s.drafts.find((d) => !closed.has(d.id))?.id ?? null };
});
