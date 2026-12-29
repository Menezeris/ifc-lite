/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * A change made from the marks of the layer Reality (AIM D-462): a BCF topic with the drawing, the elements it is about, the reason and the day it holds
 * from. The elements are proposed from the marks, the person decides. The topic is written by the platform (`change_create`), with the rights of the person.
 */

import { request } from './aimDigitize.js';
import { changeTitle } from './changeTitle.js';
import { finishDictation } from './realityDictation.js';
import { loadLayer, marksOf, openList, saveAll } from './realityLayer.js';
import { useReality, type ChangeForm, type RealityMark } from './realityLayerStore.js';

const get = () => useReality.getState();
const set = (patch: Partial<ReturnType<typeof get>>) => useReality.setState(patch);
const scene = () => import('./realityElementsScene.js');

const ownMarks = (docId: string): RealityMark[] => {
  const layer = get().layers[docId];
  return layer ? marksOf(layer, docId) : [];
};

export async function openForm(): Promise<void> {
  const { docId } = get();
  if (!docId || !(await saveAll()) || get().docId !== docId) return;
  const own = ownMarks(docId);
  if (own.length === 0) return;
  const { selected, offers, layers } = get();
  // the marks of a package may be meant for the digitization, so a picked one goes alone
  const one = layers[docId]?.package_id ? own.filter((m) => m.id === selected) : [];
  const marks = (one.length > 0 ? one : own).map((m) => m.id);
  set({
    tool: null, voice: false, selected: null, element: false, error: null, made: null,
    form: { document_id: docId, marks, options: null, picked: [], reason: null, day: offers[docId]?.day ?? '', text: '', textBefore: null },
  });
  openList();
  await propose();
}

/** The elements under the chosen marks; what the person added or decided about before stays. */
async function propose(): Promise<void> {
  const { form } = get();
  if (!form) return;
  const { document_id } = form;
  const ids = new Set(form.marks);
  const found = await scene().then((m) => m.proposeElements(document_id, ownMarks(document_id).filter((k) => ids.has(k.id)))).catch((err) => {
    console.warn('[aim-bridge] elements of a change', err);
    return [];
  });
  const now = get().form;
  if (!now || now.document_id !== document_id || now.marks !== form.marks) return;
  const kept = (now.options ?? []).filter((o) => o.kind === 'picked');
  set({ form: { ...now, options: [...kept, ...found.filter((o) => !kept.some((k) => k.guid === o.guid))] } });
}

export function editForm(change: Partial<Pick<ChangeForm, 'reason' | 'day' | 'text'>>): void {
  const { form } = get();
  if (form) set({ form: { ...form, ...change, ...(change.text !== undefined ? { textBefore: null } : {}) }, error: null });
}

export function chooseMark(id: string, chosen: boolean): void {
  const { form } = get();
  if (!form) return;
  set({ form: { ...form, marks: chosen ? [...form.marks, id] : form.marks.filter((m) => m !== id) }, error: null });
  void propose();
}

export function chooseElement(guid: string, chosen: boolean): void {
  const { form } = get();
  if (form?.options) set({ form: { ...form, options: form.options.map((o) => (o.guid === guid ? { ...o, chosen } : o)) }, error: null });
}

/** The selection changed while the form is open: elements that are not in the list are offered. */
export async function offerPicked(): Promise<void> {
  const picked = await scene().then((m) => m.pickedElements());
  const { form } = get();
  if (form) set({ form: { ...form, picked: picked.filter((p) => !form.options?.some((o) => o.guid === p.guid)) } });
}

export function addPicked(): void {
  const { form } = get();
  if (form) set({ form: { ...form, options: [...form.picked, ...(form.options ?? [])], picked: [] }, error: null });
}

/** Shows an element of the list in 3D and on the drawing. */
export function showElement(guid: string): void {
  void import('./docEntitiesScene.js').then((m) => m.selectGuidsIn3d([guid]));
}

export function closeForm(): void {
  if (get().hearing?.into === 'change') void finishDictation();
  set({ form: null, error: null });
}

/** `reasonLabel` names a reason in the language of the viewer: the title of a change without a text. */
export async function sendForm(reasonLabel: (reason: string) => string = (r) => r): Promise<void> {
  if (get().hearing?.into === 'change') await finishDictation();
  const { form, busy } = get();
  if (!form || busy) return;
  const elements = (form.options ?? []).filter((o) => o.chosen).map((o) => o.guid);
  const marks = ownMarks(form.document_id).filter((m) => form.marks.includes(m.id));
  // a topic that exists has its elements, and mostly its reason too
  const into = get().offers[form.document_id]?.into;
  const need = marks.length === 0 ? 'needMark' : elements.length === 0 && !into ? 'needElement' : form.reason === null && !into?.reason ? 'needReason' : null;
  if (need) return set({ error: { key: need } });
  const { document_id, reason, text, day } = form;
  set({ busy: true, error: null });
  try {
    const made = (await request('change_create', { document_id, marks, elements, text: changeTitle(text, marks, reasonLabel(reason ?? into?.reason ?? 'unknown')), reason, valid_from: reason === 'change' && day ? day : null })) as { id: string; ref: string; into: boolean };
    await loadLayer(document_id);
    set({ busy: false, ...(get().docId === document_id ? { form: null, made: { ...made, document_id } } : {}) });
  } catch (err) {
    // the marks and the words stay, so it can be sent again
    set({ busy: false, error: { message: err instanceof Error ? err.message : String(err) } });
    // a part of it may have been sent
    void loadLayer(document_id);
  }
}

export async function openMade(): Promise<void> {
  const { made } = get();
  if (made) await request('change_open', { id: made.id }).catch((err) => set({ error: { message: err instanceof Error ? err.message : String(err) } }));
}
