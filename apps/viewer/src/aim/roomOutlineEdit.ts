/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
/**
 * The outline of the room chosen on a drawing, while a person shapes it (AIM D-321 step 2). Every change is a step that can
 * be taken back; it goes to AIM on Save, on accepting the room, or when another room is chosen. A room shaped by hand
 * stays when the walls change; AIM keeps what the walls give, so it can go back to it.
 */

import { create } from 'zustand';
import { reload, request, tickWip, useAimDigitize } from './aimDigitize.js';
import type { DigitizeCandidate, DigitizeLayers, Pt } from './digitizePlan.js';
import { crossesItself, ringArea, sameRing, tidy, type Ring } from './roomOutline.js';

/** `drawn` = a person drew the room, its walls give no outline to go back to. */
export type OutlineOrigin = 'computed' | 'shaped' | 'drawn';

export interface OutlineRoom {
  documentId: string;
  page: number;
  nodeId: string | null;
  candidateId: string | null;
  name: string;
  ring: Pt[];
  origin: OutlineOrigin;
  printedM2: number | null;
  /** Square metres in one square point of the page. */
  scale: number | null;
}

interface OutlineState {
  room: OutlineRoom | null;
  /** The states before each change, the oldest first; empty = nothing changed. */
  steps: Pt[][];
  ring: Pt[];
  busy: boolean;
  error: string | null;
}

const CLOSED = { room: null, steps: [], ring: [], error: null };
export const useRoomOutline = create<OutlineState>()(() => ({ ...CLOSED, busy: false }));

const isRing = (v: Pt[] | Pt | undefined): v is Pt[] => Array.isArray(v?.[0]);
const roomKey = (r: OutlineRoom | null) => r && `${r.documentId}|${r.nodeId ?? r.candidateId}`;

const originOf = (c: DigitizeCandidate | undefined, ring: Ring): OutlineOrigin => {
  if (!c || c.source === 'manual' || !isRing(c.outline_pt)) return 'drawn';
  return sameRing(c.outline_pt, ring) ? 'computed' : 'shaped';
};

/** The chosen room of a drawing: a proposal, a room of the model, or null. */
export function chosenRoom(documentId: string, layers: DigitizeLayers | null, selected: string | null, selectedNode: string | null): OutlineRoom | null {
  if (!layers) return null;
  const cand = layers.candidates.find((c) => c.kind === 'room' && (selected ? c.id === selected : !!selectedNode && c.node_id === selectedNode));
  const node = layers.nodes.find((n) => n.object_type === 'space' && n.id === (selected ? cand?.node_id : selectedNode));
  const ring = node?.plan.outline_pt ?? (cand && isRing(cand.outline_pt) ? cand.outline_pt : null);
  if (!ring || ring.length < 3) return null;
  const area = ringArea(ring);
  return {
    documentId,
    page: node?.plan.page ?? cand!.page,
    nodeId: node?.id ?? null,
    candidateId: cand?.id ?? null,
    name: [node?.name ?? cand?.label, cand?.long_name].filter(Boolean).join(' '),
    ring,
    origin: originOf(cand, ring),
    printedM2: node?.plan.printed_area_m2 ?? cand?.printed_area_m2 ?? null,
    scale: node?.plan.area_m2 && area > 0 ? node.plan.area_m2 / area : null,
  };
}

/** Another room was chosen, or the drawing was read again. What was changed on the room before is saved. */
export function showOutline(room: OutlineRoom | null): void {
  const st = useRoomOutline.getState();
  if (roomKey(room) === roomKey(st.room)) {
    if (!room || (st.steps.length === 0 && !st.busy)) useRoomOutline.setState(room ? { room, ring: room.ring } : CLOSED);
    else useRoomOutline.setState({ room });
    return;
  }
  if (st.room && st.steps.length > 0 && canSave(st)) void send(st.room, { outline_pt: tidy(st.ring) });
  useRoomOutline.setState(room ? { room, ring: room.ring, steps: [], error: null } : CLOSED);
}

export function changeOutline(ring: Pt[]): void {
  const st = useRoomOutline.getState();
  if (!st.room || st.busy || sameRing(ring, st.ring)) return;
  useRoomOutline.setState({ steps: [...st.steps, st.ring], ring, error: null });
}

export function undoOutline(): void {
  const { steps } = useRoomOutline.getState();
  const before = steps.at(-1);
  if (before) useRoomOutline.setState({ steps: steps.slice(0, -1), ring: before, error: null });
}

export function dropOutline(): void {
  const { room } = useRoomOutline.getState();
  if (room) useRoomOutline.setState({ steps: [], ring: room.ring, error: null });
}

export const canSave = (st: Pick<OutlineState, 'steps' | 'ring'>): boolean => st.steps.length > 0 && !crossesItself(st.ring);

let queue: Promise<unknown> = Promise.resolve();

/** One after another: a change of the next room never overtakes the one before it. False = AIM did not take it. */
function send(room: OutlineRoom, change: { outline_pt: Pt[] } | { computed: true }): Promise<boolean> {
  const run = async () => {
    // a proposal that is not in the model yet takes its outline when it is accepted
    if (!room.nodeId) return false;
    useRoomOutline.setState({ busy: true, error: null });
    try {
      await request('update_node', { document_id: room.documentId, node_id: room.nodeId, change });
      const here = roomKey(useRoomOutline.getState().room) === roomKey(room);
      if (here) useRoomOutline.setState({ steps: [] });
      if (useAimDigitize.getState().activeDoc === room.documentId) await reload();
      void tickWip();
      return true;
    } catch (err) {
      useRoomOutline.setState({ error: err instanceof Error ? err.message : String(err) });
      return false;
    } finally {
      useRoomOutline.setState({ busy: false });
      const { activeDoc, layers, selected, selectedNode } = useAimDigitize.getState();
      if (activeDoc) showOutline(chosenRoom(activeDoc, layers, selected, selectedNode));
    }
  };
  const done = queue.then(run);
  queue = done;
  return done;
}

export async function saveOutline(): Promise<boolean> {
  const st = useRoomOutline.getState();
  if (!st.room || st.busy || !canSave(st)) return false;
  return send(st.room, { outline_pt: tidy(st.ring) });
}

/** Back to the outline its walls give. */
export async function computedOutline(): Promise<boolean> {
  const { room, busy } = useRoomOutline.getState();
  if (!room || busy || room.origin !== 'shaped') return false;
  return send(room, { computed: true });
}

/** Before the chosen proposal is accepted: its outline is saved, or goes with the answer when it has no room yet. Null = not now. */
export async function outlineForAnswer(candidateId: string): Promise<{ outline_pt?: Pt[] } | null> {
  const st = useRoomOutline.getState();
  if (st.room?.candidateId !== candidateId || st.steps.length === 0) return {};
  if (st.busy || !canSave(st)) return null;
  if (!st.room.nodeId) return { outline_pt: tidy(st.ring) };
  return (await saveOutline()) ? {} : null;
}

/**
 * The keys of a changed outline: Ctrl+Enter saves, Escape drops the changes, Ctrl+Z takes one back. True = it was for the
 * outline. Samuel 24 Dec: a plain Enter saved by mistake; with a changed outline it now saves nothing and does nothing
 * else either (no acceptance of a proposal), the bar says Ctrl+Enter.
 */
export function outlineKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): boolean {
  const st = useRoomOutline.getState();
  if (!st.room || st.steps.length === 0 || e.altKey || e.shiftKey) return false;
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'Enter') {
      // a proposal without a room takes the changed outline with its acceptance, which Ctrl+Enter then asks for
      if (!st.room.nodeId) return false;
      void saveOutline();
      return true;
    }
    if (e.key.toLowerCase() !== 'z') return false;
    undoOutline();
    return true;
  }
  if (e.key === 'Escape') dropOutline();
  else if (e.key !== 'Enter') return false;
  return true;
}
