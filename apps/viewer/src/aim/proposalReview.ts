/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AI proposals in the model (Samuel 20 Dec, release 6 feedback 23): AIM writes every proposal read from a drawing into
 * the work-in-progress light IFC at once, as a normal element with the pset `AIM_Digitalizacia` (Stav = Návrh, Istota,
 * NavrhId = the candidate, VykresId = the drawing). Selected in 3D or in the tree, one or many are accepted or rejected
 * from the Properties panel through the host (`PASSPORT_REQUEST` confirm / reject, the person's own rights); the
 * accepted element keeps its GlobalId, the rejected one leaves the model at the next build.
 */

import { create } from 'zustand';
import { useViewerStore } from '@/store';
import { toGlobalIdFromModels } from '@/store/globalId';
import { stringToEntityRef } from '@/store/entity-ref';
import { createLensDataProvider } from '@/lib/lens';
import { reload, request, tickWip, useAimDigitize } from './aimDigitize.js';
import { readProposals, type ModelProposal } from './proposalRead.js';

export type { ModelProposal } from './proposalRead.js';

/** Global ids of the current selection (multi-select first, then the single selected entity). */
export function selectionGlobalIds(): number[] {
  const s = useViewerStore.getState();
  if (s.selectedEntitiesSet.size > 1) {
    return [...s.selectedEntitiesSet].map(stringToEntityRef).filter((r) => r.expressId > 0)
      .map((r) => toGlobalIdFromModels(s.models, r.modelId, r.expressId));
  }
  if (s.selectedEntityIds.size > 0) return [...s.selectedEntityIds];
  if (s.selectedEntity) return [toGlobalIdFromModels(s.models, s.selectedEntity.modelId, s.selectedEntity.expressId)];
  return s.selectedEntityId !== null ? [s.selectedEntityId] : [];
}

/** The open proposals of the current selection, read from the loaded models. */
export function selectedProposals(decided: ReadonlySet<string>): ModelProposal[] {
  const s = useViewerStore.getState();
  if (s.models.size === 0 && !s.ifcDataStore) return [];
  const provider = createLensDataProvider(s.models, s.ifcDataStore, s.mutationViews, s.resolveGlobalIdFromModels);
  return readProposals(provider, selectionGlobalIds(), decided);
}

interface ProposalReviewState {
  /** Candidates decided here; the card forgets them only when the rebuilt model no longer says Návrh. */
  decided: Set<string>;
  busy: boolean;
  error: string | null;
  /** How many were decided in the last run (the note while the model rebuilds). */
  lastDone: number;
}

export const useProposalReview = create<ProposalReviewState>()(() => ({ decided: new Set(), busy: false, error: null, lastDone: 0 }));

/** Accepts or rejects the proposals one by one; the first failure stops the rest and is shown. */
export async function decideProposals(list: readonly ModelProposal[], action: 'confirm' | 'reject'): Promise<number> {
  if (list.length === 0 || useProposalReview.getState().busy) return 0;
  useProposalReview.setState({ busy: true, error: null });
  let done = 0;
  try {
    for (const p of list) {
      await request(action, { document_id: p.documentId, candidate_id: p.candidateId });
      done += 1;
      useProposalReview.setState((s) => ({ decided: new Set(s.decided).add(p.candidateId) }));
    }
  } catch (err) {
    useProposalReview.setState({ error: err instanceof Error ? err.message : String(err) });
  } finally {
    useProposalReview.setState({ busy: false, lastDone: done });
    if (done > 0) {
      // the drawing's layers (when Digitize is on) and the work-in-progress model pick the decisions up
      if (useAimDigitize.getState().activeDoc) void reload();
      void tickWip();
    }
  }
  return done;
}
