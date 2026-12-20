/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** Reading AI proposals out of the model's pset AIM_Digitalizacia (feedback 23); pure, see proposalReview.ts. */

export const PROPOSAL_PSET = 'AIM_Digitalizacia';
export const PROPOSED = 'Návrh';

export interface ModelProposal {
  globalId: number;
  candidateId: string;
  documentId: string;
  confidence: number | null;
}

interface ValueReader {
  getPropertyValue(globalId: number, pset: string, prop: string): unknown;
}

const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const raw = typeof v === 'object' && 'value' in (v as Record<string, unknown>) ? (v as { value: unknown }).value : v;
  return raw === null || raw === undefined ? null : String(raw).trim();
};

/** The open proposals among the given entities; ones decided in this session are left out until the model reloads. */
export function readProposals(reader: ValueReader, globalIds: Iterable<number>, decided: ReadonlySet<string>): ModelProposal[] {
  const out: ModelProposal[] = [];
  const seen = new Set<string>();
  for (const id of globalIds) {
    if (text(reader.getPropertyValue(id, PROPOSAL_PSET, 'Stav')) !== PROPOSED) continue;
    const candidateId = text(reader.getPropertyValue(id, PROPOSAL_PSET, 'NavrhId'));
    const documentId = text(reader.getPropertyValue(id, PROPOSAL_PSET, 'VykresId'));
    if (!candidateId || !documentId || decided.has(candidateId) || seen.has(candidateId)) continue;
    seen.add(candidateId);
    const conf = Number(text(reader.getPropertyValue(id, PROPOSAL_PSET, 'Istota')));
    out.push({ globalId: id, candidateId, documentId, confidence: Number.isFinite(conf) && conf > 0 ? conf : null });
  }
  return out;
}
