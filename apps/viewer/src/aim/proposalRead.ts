/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The AI proposals of the model (feedback 23) as AIM answers them (`PASSPORT_REQUEST proposals`); pure, see
 * proposalReview.ts. The file says nothing about them: a light IFC holds only what an architect would deliver (D-303). */

export interface OpenProposal {
  candidateId: string;
  documentId: string;
  /** 0 to 100, null when the reading gave none. */
  confidence: number | null;
  /** The comment it was sent back to the AI with (Samuel 23 Dec): it waits for the next reading of its drawing. */
  rework?: string;
}

export interface ModelProposal extends OpenProposal {
  globalId: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The open proposals by the GlobalId of their element. */
export function parseProposals(raw: unknown): Map<string, OpenProposal> {
  const list = isObj(raw) && Array.isArray(raw.proposals) ? raw.proposals : [];
  const out = new Map<string, OpenProposal>();
  for (const p of list) {
    if (!isObj(p) || typeof p.ifc_guid !== 'string' || typeof p.candidate_id !== 'string' || typeof p.document_id !== 'string') continue;
    const share = typeof p.confidence === 'number' ? Math.round(p.confidence * 100) : 0;
    const item: OpenProposal = { candidateId: p.candidate_id, documentId: p.document_id, confidence: share > 0 ? share : null };
    if (typeof p.rework === 'string' && p.rework) item.rework = p.rework;
    out.set(p.ifc_guid, item);
  }
  return out;
}

/** The open proposals among the given elements; ones decided in this session are left out until AIM is asked again. */
export function readProposals(
  open: ReadonlyMap<string, OpenProposal>,
  elements: Iterable<{ globalId: number; guid: string | null | undefined }>,
  decided: ReadonlySet<string>,
): ModelProposal[] {
  const out = new Map<string, ModelProposal>();
  for (const { globalId, guid } of elements) {
    const p = guid ? open.get(guid) : undefined;
    if (p && !decided.has(p.candidateId) && !out.has(p.candidateId)) out.set(p.candidateId, { ...p, globalId });
  }
  return [...out.values()];
}
