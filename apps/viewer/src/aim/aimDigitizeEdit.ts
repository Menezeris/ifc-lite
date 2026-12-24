/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Kreslenie pri Digitalizácii vo vieweri (AIM D-292 F2): miestnosť klikaním po rohoch (Enter alebo klik na prvý
 * roh ju uzavrie), prvok klikom s typom z palety (klávesy 1 až 8), posun rohov miestnosti a bodu prvku. Nakreslené
 * ide do AIM ako ručný návrh (`add`, istota 1) a hneď sa potvrdí, lebo človek ho nakreslil zámerne; posun je
 * `update_node`. Výber potvrdeného uzla vyberie ten istý prvok v 3D (lišta nastaví `setSceneSelect`).
 */

import { reload, request, select, tickWip, useAimDigitize, type DigitizeTool } from './aimDigitize.js';
import { ELEMENT_PALETTE, type Pt } from './digitizePlan.js';

/** Výber v 3D podľa GlobalId; nastaví ho lišta (digitizeScene.ts), aby tento modul nepotreboval store vieweru. */
let selectInScene: ((guid: string) => void) | null = null;
export function setSceneSelect(fn: ((guid: string) => void) | null): void {
  selectInScene = fn;
}

/** Klik bližšie ako toľko bodov PDF k prvému rohu uzavrie miestnosť. */
export const CLOSE_RING_PT = 8;

export function setTool(tool: DigitizeTool): void {
  useAimDigitize.setState({ tool, draft: null, selected: null });
}

export function setElementKey(key: string): void {
  if (ELEMENT_PALETTE.some((p) => p.key === key)) useAimDigitize.setState({ tool: 'element', elementKey: key, draft: null });
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Klik na stranu podľa nástroja: roh miestnosti, alebo nový prvok. */
export function pagePoint(page: number, pt: Pt): void {
  const { tool, draft } = useAimDigitize.getState();
  if (tool === 'element') {
    void createElement(page, pt);
    return;
  }
  if (tool === 'calibrate') {
    // Dva body známeho rozmeru; tretí klik začne odznova.
    const keep = draft && draft.page === page && draft.points.length < 2 ? draft.points : [];
    useAimDigitize.setState({ draft: { page, points: [...keep, pt] } });
    return;
  }
  if (tool !== 'room') return;
  if (draft && draft.page === page && draft.points.length >= 3 && dist(draft.points[0], pt) <= CLOSE_RING_PT) {
    void finishRoom();
    return;
  }
  const points = draft && draft.page === page ? [...draft.points, pt] : [pt];
  useAimDigitize.setState({ draft: { page, points } });
}

/** Posledný roh preč (Backspace pri kreslení). */
export function undoPoint(): void {
  const { draft } = useAimDigitize.getState();
  if (!draft) return;
  useAimDigitize.setState({ draft: draft.points.length > 1 ? { ...draft, points: draft.points.slice(0, -1) } : null });
}

async function write(run: () => Promise<void>): Promise<void> {
  if (useAimDigitize.getState().busy) return;
  useAimDigitize.setState({ busy: true, error: null });
  try {
    await run();
    await reload();
    void tickWip();
  } catch (err) {
    useAimDigitize.setState({ error: err instanceof Error ? err.message : String(err) });
  } finally {
    useAimDigitize.setState({ busy: false });
  }
}

/** Ručný návrh do AIM a hneď jeho potvrdenie. */
async function addAndConfirm(doc: string, item: Record<string, unknown>, fields: Record<string, unknown> = {}): Promise<void> {
  const out = (await request('add', { document_id: doc, item })) as { candidates?: Array<{ id?: unknown }> } | null;
  const id = out?.candidates?.[0]?.id;
  if (typeof id !== 'string') throw new Error('AIM nevrátil nový návrh.');
  await request('confirm', { document_id: doc, candidate_id: id, fields });
}

/** Uzavrie rozkreslenú miestnosť (aspoň 3 rohy). */
export async function finishRoom(): Promise<void> {
  const { activeDoc, draft } = useAimDigitize.getState();
  if (!activeDoc || !draft || draft.points.length < 3) return;
  useAimDigitize.setState({ draft: null });
  await write(() => addAndConfirm(activeDoc, { kind: 'room', page: draft.page, outline_pt: draft.points }));
}

export async function createElement(page: number, pt: Pt): Promise<void> {
  const { activeDoc, elementKey } = useAimDigitize.getState();
  const type = ELEMENT_PALETTE.find((p) => p.key === elementKey);
  if (!activeDoc || !type) return;
  const item = { kind: 'element', page, outline_pt: pt, ifc_type: type.ifc_type, ...(type.predefined_type ? { predefined_type: type.predefined_type } : {}) };
  await write(() => addAndConfirm(activeDoc, item, type.object_type ? { object_type: type.object_type } : {}));
}

/** A proposal chosen on the drawing; one that is in the model already is chosen there too, and so on the page beside it. */
export function selectCandidate(id: string): void {
  select(id);
  const { layers } = useAimDigitize.getState();
  const nodeId = layers?.candidates.find((c) => c.id === id)?.node_id;
  const guid = nodeId && layers?.nodes.find((n) => n.id === nodeId)?.ifc_guid;
  if (guid) selectInScene?.(guid);
}

/** Vyberie potvrdený uzol na výkrese a ten istý prvok v 3D (ak ho rozpracovaný model už má). */
export function selectNode(id: string | null): void {
  useAimDigitize.setState({ selectedNode: id, selected: null });
  const node = id ? useAimDigitize.getState().layers?.nodes.find((n) => n.id === id) : null;
  if (node?.ifc_guid) selectInScene?.(node.ifc_guid);
}

/** Posun bodu prvku (po pustení myši); obrys miestnosti mení roomOutlineEdit.ts. */
export async function moveNode(id: string, change: { at_pt: Pt }): Promise<void> {
  const doc = useAimDigitize.getState().activeDoc;
  if (!doc) return;
  await write(async () => {
    await request('update_node', { document_id: doc, node_id: id, change });
  });
}
