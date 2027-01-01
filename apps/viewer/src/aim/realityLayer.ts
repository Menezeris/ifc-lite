/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * What the layer Reality does (AIM D-413): reads the layer of the package of a drawing, writes a mark, its words or the text for the whole building, and
 * hands the package to Drawing digitization. Every read and write goes through the host (`PASSPORT_REQUEST` reality*, digitize-protocol.ts), so the rights
 * are those of the person in the platform.
 */

import { openPropertiesSlot } from './ownProperties.js';
import { useViewerStore } from '@/store';
import { liftStartFold } from '@/components/viewer/welcome/useEmptyStartFold';
import { mobilePanelHost } from '@/lib/layout/form-factor';
import { request } from './aimDigitize.js';
import { SOURCE } from './bridge-core.js';
import { idsHostPost } from './idsHost.js';
import { useModelCheck, withModelCheck } from './aimModelCheckStore.js';
import { missing, sizeOf, spokenInto } from './realityGeometry.js';
import { cancelDictation, finishDictation, micOf, startDictation } from './realityDictation.js';
import { realityShown, useReality, type ChangeOffer, type RealityDraft, type RealityLayer, type RealityMark, type RealityShape, type RealityTool } from './realityLayerStore.js';

const get = () => useReality.getState();
const set = (patch: Partial<ReturnType<typeof get>>) => useReality.setState(patch);
const messageOf = (err: unknown) => ({ message: err instanceof Error ? err.message : String(err) });

export const marksOf = (layer: RealityLayer, docId: string): RealityMark[] => layer.marks.filter((m) => m.document_id === docId);

// ---------- reading ----------

let readSeq = 0;

export async function loadLayer(docId: string): Promise<void> {
  const seq = ++readSeq;
  try {
    const { layer, dictation, change } = (await request('reality', { document_id: docId })) as { layer: RealityLayer | null; dictation?: unknown; change?: ChangeOffer };
    const mic = micOf(dictation);
    set({ offers: { ...get().offers, [docId]: change ?? null }, mic, ...(mic ? {} : { voice: false }) });
    // the answer of an older question must not bring back a mark that is gone; the first answer of a drawing always counts
    if (seq === readSeq || get().layers[docId] === undefined) set({ layers: { ...get().layers, [docId]: layer ?? null } });
  } catch (err) {
    // a host without the layer refuses the action: the drawing opens as before
    console.warn('[aim-bridge] reality failed', err);
    if (get().layers[docId] === undefined) set({ layers: { ...get().layers, [docId]: null } });
    else set({ error: messageOf(err) });
  }
}

/** The pane of a drawing is there, or gone. */
export function mountDrawing(docId: string): () => void {
  const { docId: before } = get();
  if (before !== docId) {
    void saveDraft();
    set({ docId, selected: null, next: null, form: null, made: null });
  }
  void loadLayer(docId).then(() => openWanted(docId));
  return () => {
    if (get().docId !== docId) return;
    void saveDraft();
    void saveWords();
    set({ docId: null, tool: null, voice: false, next: null, form: null, made: null });
    foldBack();
  };
}

/** The platform opened the drawing to draw a change on it (AIM D-462): the layer is on as soon as it is read. */
export async function drawOn(docId: string): Promise<void> {
  set({ wanted: docId });
  if (get().docId !== docId) return; // the pane that is coming opens it
  await loadLayer(docId);
  openWanted(docId);
}

function openWanted(docId: string): void {
  if (get().wanted !== docId || get().docId !== docId) return;
  set({ wanted: null });
  if (realityShown(get().layers[docId])) showLayer();
}

// ---------- the layer on and off ----------

/** Without a model the right column is folded; a drawing opens without one, so the list lifts the fold and gives it back when it closes. */
let lifted = false;
export const openList = () => {
  lifted = liftStartFold('right') || lifted;
  openPropertiesSlot();
};
const foldBack = () => {
  const { startFoldLifted, setStartFoldLifted } = useViewerStore.getState();
  if (lifted) setStartFoldLifted({ ...startFoldLifted, right: false });
  lifted = false;
};
/** On a phone the list covers the drawing, so it opens only when something is to be written. */
const covers = () => {
  const { isMobile, formFactor } = useViewerStore.getState();
  return isMobile && mobilePanelHost(formFactor) === 'sheet';
};
const uncover = () => {
  if (covers()) useViewerStore.getState().setRightPanelCollapsed(true);
};

export function showLayer(): void {
  set({ on: true, element: false, error: null, nowhere: false });
  if (!covers()) openList();
}

/** Closing never loses a mark: what cannot be saved yet stays open and says why. */
export async function hideLayer(): Promise<boolean> {
  if (!(await saveAll()) || !(await saveWords())) return false;
  set({ on: false, form: null, made: null, tool: null, voice: false, next: null, selected: null, element: false, nowhere: false });
  foldBack();
  return true;
}

export function pickTool(tool: RealityTool | null): void {
  // the sentence being said still belongs to the mark that is open
  if (tool !== null && !(get().hearing?.into === 'draft' ? finishFirst() : mayDraw())) return;
  set({ tool: get().tool === tool ? null : tool, selected: null, form: null, made: null });
  uncover();
}

/** The voice on or off beside the picked tool. A mark that is open and has no words yet is listened to at once. */
export function setVoice(on: boolean): void {
  if (voiceState() === null || get().voice === on) return;
  set({ voice: on, selected: null });
  const { draft, hearing } = get();
  if (!on) {
    if (hearing?.into === 'draft') void finishDictation();
  } else if (draft && !draft.text.trim() && !hearing) void startDictation('draft');
  else uncover();
}

/** What the microphone in the top bar of the platform is told (AIM D-457); null = there is nothing to dictate into. */
function voiceState(): 'on' | 'off' | null {
  const { on, docId, layers, mic, voice } = get();
  if (!on || !docId || !mic || !layers[docId]?.can_edit) return null;
  return voice ? 'on' : 'off';
}

let told: ReturnType<typeof voiceState> = null;
useReality.subscribe(() => {
  const state = voiceState();
  if (state === told) return;
  told = state;
  idsHostPost()?.({ source: SOURCE, type: 'REALITY_VOICE', state });
});

const finishFirst = () => {
  void finishDictation();
  return true;
};

/** Before the next drawing: the mark being written is saved, or it says what it still needs. */
export function mayDraw(): boolean {
  if (get().hearing?.into === 'draft') {
    // the sentence belongs to the mark being written, so it is finished and shown first
    void finishDictation();
    return false;
  }
  if (held()) return false;
  void saveDraft();
  return true;
}

/** A new stroke. While a sentence is being said it ends that sentence; what was drawn waits until the mark before it is saved. */
export function mayStroke(): boolean {
  if (get().next) {
    held(); // one more already waits, the list says for what
    return false;
  }
  return get().hearing?.into === 'draft' ? finishFirst() : mayDraw();
}

/** The mark that is open cannot be saved by itself: something is missing, or its words need an answer. */
function held(): boolean {
  const { draft } = get();
  const need = draft && missing(draft);
  if (!need && !draft?.said?.spoken.doubt) return false;
  set({ error: need ? { key: need } : null, element: false });
  openList();
  return true;
}

/** How many marks were opened: a save that waited for the end of a sentence must not take the next one. */
let opened = 0;

function openDraft(next: NonNullable<ReturnType<typeof get>['next']>): void {
  opened += 1;
  set({ draft: { ...next, id: null, text: '', size: '' }, form: null, made: null, next: null, selected: null, error: null, element: false });
  openList();
  if (get().voice) void startDictation('draft');
}

const openNext = () => {
  const { next } = get();
  if (next) openDraft(next);
  return next !== null;
};

export function drawn(docId: string, shape: RealityShape, shapes?: RealityDraft['shapes']): void {
  const next = { ...shape, document_id: docId, ...(shapes ? { shapes } : {}) };
  if (!get().draft) return openDraft(next);
  set({ next });
  void saveDraft();
}

/** Pointed at with the voice alone: until the words say what it is, it is an arrow to a tapped place or a line where it was dragged. */
export function pointed(docId: string, page: number, shapes: NonNullable<RealityDraft['shapes']>): void {
  const kind = shapes.line ? 'line' : 'arrow';
  drawn(docId, { page, kind, points: shapes[kind]! }, shapes);
}

export function select(id: string | null): void {
  set({ selected: id, element: false });
  if (id) openList();
}

export function editMark(mark: RealityMark): void {
  if (!mayDraw()) return;
  const { page, kind, points, document_id, id, text, size_mm } = mark;
  opened += 1;
  set({ draft: { page, kind, points, document_id, id, text, size: size_mm === null ? '' : String(size_mm) }, selected: id });
}

export function changeDraft(change: Partial<Pick<RealityDraft, 'text' | 'size'>>): void {
  const { draft } = get();
  if (draft) set({ draft: { ...draft, ...change, said: undefined }, error: null });
}

/** Another meaning of the same place, with the words read for it. */
export function changeKind(kind: RealityTool): void {
  const { draft } = get();
  const points = draft?.shapes?.[kind];
  if (draft && points) set({ draft: spokenInto({ ...draft, kind, points }), error: null });
}

export function dropDraft(): void {
  if (get().hearing?.into === 'draft') cancelDictation();
  set({ draft: null, error: null });
  openNext();
}

// ---------- writing ----------

let queue: Promise<unknown> = Promise.resolve();

/** One write after another; what the platform says is read again, also after a refusal. */
function write(docId: string, work: () => Promise<unknown>): Promise<boolean> {
  const mine = queue.then(async () => {
    set({ busy: true, error: null });
    let failed: { message: string } | null = null;
    try {
      await work();
    } catch (err) {
      failed = messageOf(err);
    }
    await loadLayer(docId);
    set({ busy: false, ...(failed ? { error: failed } : {}) });
    // the list of the check counts what a correction would get
    if (!failed && useModelCheck.getState().announced) void withModelCheck((m) => m.checkChanged());
    return failed === null;
  });
  queue = mine;
  return mine;
}

/** True when there is nothing left to save. `asked` = the person pressed Save and saw the words, so a doubt about them does not hold the mark. */
export async function saveDraft(asked = false): Promise<boolean> {
  const mine = opened;
  const heard = get().hearing?.into === 'draft';
  if (heard) await finishDictation();
  const { draft, layers } = get();
  if (!draft || mine !== opened) return true;
  if ((!asked || heard) && draft.said?.spoken.doubt) return !held();
  if (missing(draft)) return !held();
  const layer = layers[draft.document_id];
  const text = draft.text.trim();
  const { id, document_id, page, kind, points } = draft;
  const size_mm = sizeOf(draft.size) ?? null;
  const mark = { ...(id ? { id } : {}), page, kind, points, text, size_mm };
  // it stays in its place while it is being saved, and the next one can be drawn meanwhile
  if (layer) {
    const own = marksOf(layer, document_id);
    const old = own.find((m) => m.id === id);
    const now: RealityMark = { ...mark, id: id ?? 'saving', document_id, name: old?.name ?? '', n: old?.n ?? Math.max(0, ...own.map((m) => m.n)) + 1 };
    readSeq += 1;
    set({ layers: { ...layers, [document_id]: { ...layer, marks: old ? layer.marks.map((m) => (m === old ? now : m)) : [...layer.marks, now] } } });
  }
  set({ draft: null, error: null });
  // on a phone the next place can be pointed at right away; the list comes back when the mark could not be saved
  if (!openNext() && (get().tool || get().voice)) uncover();
  const ok = await write(document_id, () => request('reality_save', { document_id, mark }));
  if (!ok && !get().draft) {
    set({ draft });
    if (get().tool || get().voice) openList();
  }
  return ok;
}

/** The mark that is open and the one waiting after it. */
export async function saveAll(): Promise<boolean> {
  while (get().draft) if (!(await saveDraft())) return false;
  return true;
}

export async function removeMark(mark: RealityMark): Promise<boolean> {
  if (get().draft?.id === mark.id) dropDraft();
  set({ selected: null });
  return write(mark.document_id, () => request('reality_remove', { document_id: mark.document_id, id: mark.id }));
}

export async function saveWords(): Promise<boolean> {
  const { docId, layers } = get();
  if (get().hearing?.into === 'words') await finishDictation();
  const { words } = get();
  const layer = docId ? layers[docId] : null;
  if (words === null || !docId || !layer?.package_id) return true;
  const text = words.trim();
  if (text === layer.text) {
    set({ words: null });
    return true;
  }
  const ok = await write(docId, () => request('reality_text', { package_id: layer.package_id, text }));
  // what was written meanwhile stays
  if (ok && get().words === words) set({ words: null });
  return ok;
}

/** To the package in Drawing digitization, where the agent gets the marks with its next run. Starts nothing by itself. */
export async function useInDigitization(): Promise<void> {
  const { docId, layers } = get();
  const layer = docId ? layers[docId] : null;
  if (!layer?.package_id || !(await saveAll()) || !(await saveWords())) return;
  try {
    const { opened } = (await request('reality_use', { package_id: layer.package_id })) as { opened: boolean };
    set({ nowhere: !opened });
  } catch (err) {
    set({ error: messageOf(err) });
  }
}

/** Another drawing of the package with marks on it. */
export function openDrawing(docId: string): boolean {
  const vs = useViewerStore.getState();
  if (!vs.viewerDocuments.has(docId)) return false;
  vs.openDocument(docId);
  return true;
}
