/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AI proposals in the model (Samuel 20 Dec, release 6 feedback 23): AIM writes every proposal read from a drawing into
 * the work-in-progress light IFC at once, as a normal element. Which elements are still proposals AIM says by GlobalId
 * (`PASSPORT_REQUEST` proposals, D-303), asked for every new version of a model built from drawings. Selected in 3D or
 * in the tree, one or many are accepted or rejected from the Properties panel through the host (confirm / reject, the
 * person's own rights); the accepted element keeps its GlobalId, the rejected one leaves the model at the next build.
 */

import { create } from 'zustand';
import { useViewerStore } from '@/store';
import { stringToEntityRef } from '@/store/entity-ref';
import { toGlobalIdFromModels } from '@/store/globalId';
import type { EntityRef } from '@/store/types';
import { reload, request, tickWip, useAimDigitize } from './aimDigitize.js';
import { guidForEntity } from './bridge-core.js';
import { parseProposals, readProposals, type ModelProposal, type OpenProposal } from './proposalRead.js';
import { isPassportLabel } from './AimStoreyElevation';
import { modelLabel } from './storeyTreeFlat.js';

export type { ModelProposal } from './proposalRead.js';

/** The elements of the current selection (multi-select first, then the single selected entity). */
export function selectedElements(): EntityRef[] {
  const s = useViewerStore.getState();
  if (s.selectedEntitiesSet.size > 1) return [...s.selectedEntitiesSet].map(stringToEntityRef).filter((r) => r.expressId > 0);
  if (s.selectedEntityIds.size > 0) {
    return [...s.selectedEntityIds].map((id) => s.resolveGlobalIdFromModels(id)).filter((r): r is EntityRef => !!r);
  }
  return s.selectedEntity ? [s.selectedEntity] : [];
}

/** The open proposals of the current selection. */
export function selectedProposals(open: ReadonlyMap<string, OpenProposal>, decided: ReadonlySet<string>): ModelProposal[] {
  if (open.size === 0) return [];
  const { models } = useViewerStore.getState();
  const elements = selectedElements().map((ref) => ({
    globalId: toGlobalIdFromModels(models, ref.modelId, ref.expressId), guid: guidForEntity(models, ref),
  }));
  return readProposals(open, elements, decided);
}

/** The loaded models built from drawings, as one text: it changes with every new version of them. */
export function passportModelsKey(models: ReadonlyMap<string, { name: string; loadedAt: number }>): string {
  return [...models].filter(([, m]) => isPassportLabel(modelLabel(m.name))).map(([id, m]) => `${id}@${m.loadedAt}`).join('|');
}

/** Asks AIM which elements are proposals now; an older host leaves the card empty. */
export async function loadProposals(): Promise<void> {
  try {
    useProposalReview.setState({ open: parseProposals(await request('proposals', {})), decided: new Set() });
  } catch (err) {
    console.warn('[aim proposals] not loaded', err);
  }
}

interface ProposalReviewState {
  /** The open proposals by GlobalId, as AIM last said. */
  open: ReadonlyMap<string, OpenProposal>;
  /** Candidates decided here; the card forgets them when AIM is asked again (a rebuilt model). */
  decided: Set<string>;
  busy: boolean;
  error: string | null;
  /** How many were decided in the last run (the note while the model rebuilds). */
  lastDone: number;
}

export const useProposalReview = create<ProposalReviewState>()(() => ({ open: new Map(), decided: new Set(), busy: false, error: null, lastDone: 0 }));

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

/**
 * Sends the proposals back to the AI with one comment (Samuel 23 Dec): they stay in the model, marked as waiting, and
 * the comment goes to the next reading of their drawing, which a person starts at the package ("Prepracovať").
 */
export async function reworkProposals(list: readonly ModelProposal[], text: string): Promise<number> {
  const comment = text.trim();
  if (list.length === 0 || !comment || useProposalReview.getState().busy) return 0;
  useProposalReview.setState({ busy: true, error: null });
  let done = 0;
  try {
    for (const p of list) {
      await request('rework', { document_id: p.documentId, candidate_id: p.candidateId, text: comment });
      done += 1;
      useProposalReview.setState((s) => {
        const open = new Map(s.open);
        for (const [guid, o] of open) if (o.candidateId === p.candidateId) open.set(guid, { ...o, rework: comment });
        return { open };
      });
    }
  } catch (err) {
    useProposalReview.setState({ error: err instanceof Error ? err.message : String(err) });
  } finally {
    useProposalReview.setState({ busy: false });
    // a proposal picked on the drawing shows its mark from the layers
    if (done > 0 && useAimDigitize.getState().activeDoc) void reload();
  }
  return done;
}
