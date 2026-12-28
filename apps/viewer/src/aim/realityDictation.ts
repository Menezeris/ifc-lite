/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Dictation in the layer Reality (AIM D-413 addendum). The host listens, because the viewer is a frame of another origin and has no microphone of its own:
 * `dictation_start` {language?}, the words come in `DICTATION_TEXT` {text, error?} while the person speaks, and `dictation_stop` {discard?} gives
 * the sentence read as a mark. Only one place listens at a time.
 */

import { request } from './aimDigitize.js';
import { joined, spokenInto } from './realityGeometry.js';
import { saveWords } from './realityLayer.js';
import { DICTATION_LANGUAGES, useReality, type DictateInto, type DictationLanguage, type RealityDraft, type SpokenMark } from './realityLayerStore.js';

const get = () => useReality.getState();
const set = (patch: Partial<ReturnType<typeof get>>) => useReality.setState(patch);

/** The offer of the host in the answer of `reality`. */
export const micOf = (offer: unknown): DictationLanguage | null =>
  DICTATION_LANGUAGES.find((l) => l === (offer as { language?: unknown } | null | undefined)?.language) ?? null;

/** The dictation the answers belong to; an answer of an older one says nothing. */
let turn = 0;
let ending: Promise<void> | null = null;

export async function startDictation(into: DictateInto, language?: DictationLanguage): Promise<void> {
  if (get().hearing) await finishDictation();
  const { mic } = get();
  if (!mic || (into === 'draft' && !get().draft) || (into === 'change' && !get().form)) return;
  const mine = ++turn;
  set({ hearing: { into, text: '', ending: false }, error: null, ...(language ? { mic: language } : {}) });
  try {
    await request('dictation_start', { language: language ?? mic });
  } catch (err) {
    console.warn('[aim-bridge] dictation failed', err);
    if (mine === turn) set({ hearing: null, voice: false, error: { key: 'micFailed' } });
  }
}

function take(spoken: SpokenMark): void {
  const { hearing, draft, words, wordsBefore, docId, layers } = get();
  set({ hearing: null });
  if (!hearing || !spoken.text) return;
  if (hearing.into === 'words') {
    const before = words ?? (docId ? layers[docId]?.text : '') ?? '';
    set({ words: joined(before, spoken.text), wordsBefore: wordsBefore ?? before });
    return;
  }
  if (hearing.into === 'change') {
    const { form } = get();
    if (form) set({ form: { ...form, text: joined(form.text, spoken.text), textBefore: form.textBefore ?? form.text } });
    return;
  }
  if (!draft) return;
  put({ ...draft, said: { spoken, before: { text: draft.text, size: draft.size } } });
}

/** The words choose the kind only for a place that was pointed at; what a tapped place cannot be is said in words by its arrow. */
function put(draft: RealityDraft & { said: NonNullable<RealityDraft['said']> }): void {
  const kind = draft.shapes ? (draft.shapes[draft.said.spoken.kind] ? draft.said.spoken.kind : 'arrow') : draft.kind;
  set({ draft: spokenInto({ ...draft, kind, points: draft.shapes?.[kind] ?? draft.points }), error: null });
}

/** The words as they are, when nobody read them. */
const plain = (text: string): SpokenMark => ({ kind: 'arrow', size_mm: null, text, rest: text });

/** Ends the dictation and puts the words into their field; the text for the whole building is saved like after typing. */
export function finishDictation(): Promise<void> {
  ending ??= finish().finally(() => { ending = null; });
  return ending;
}

async function finish(): Promise<void> {
  const { hearing } = get();
  if (!hearing) return;
  const mine = turn;
  set({ hearing: { ...hearing, ending: true } });
  let said: SpokenMark | null;
  try {
    ({ said } = (await request('dictation_stop', {})) as { said: SpokenMark | null });
  } catch (err) {
    console.warn('[aim-bridge] dictation failed', err);
    said = null;
  }
  if (mine !== turn || !get().hearing) return;
  take(said ?? plain(get().hearing!.text));
  if (hearing.into === 'words') await saveWords();
}

/** The words are not wanted. */
export function cancelDictation(): void {
  if (!get().hearing) return;
  turn += 1;
  set({ hearing: null });
  void request('dictation_stop', { discard: true }).catch((err) => console.warn('[aim-bridge] dictation failed', err));
}

/** The answer to a doubt about the words: the sentence with the denial, or the one that was heard. */
export function settleDoubt(denied: boolean): void {
  const { draft } = get();
  const doubt = draft?.said?.spoken.doubt;
  if (!draft?.said || !doubt) return;
  const { doubt: _asked, ...heard } = draft.said.spoken;
  put({ ...draft, said: { ...draft.said, spoken: denied ? doubt.as : heard } });
}

export function undoDictation(into: DictateInto): void {
  const { draft, form, wordsBefore } = get();
  if (into === 'draft') {
    if (draft?.said) set({ draft: { ...draft, ...draft.said.before, said: undefined }, error: null });
  } else if (into === 'change') {
    if (form && form.textBefore !== null) set({ form: { ...form, text: form.textBefore, textBefore: null } });
  } else if (wordsBefore !== null) {
    set({ words: wordsBefore, wordsBefore: null });
    void saveWords();
  }
}

/** `DICTATION_TEXT` of the host: the words so far, or why it stopped listening. */
export function handleDictationText(raw: unknown): void {
  const { text, error } = raw as { text?: unknown; error?: unknown };
  const { hearing } = get();
  if (!hearing || typeof text !== 'string') return;
  set({ hearing: { ...hearing, text } });
  if (error === undefined) return;
  // another page of the platform listens now, so the voice here is off and what was heard stays
  if (error === 'taken') set({ voice: false });
  if (error === 'idle' || error === 'taken') return void finishDictation();
  // the host has already let the microphone go; what it heard stays
  turn += 1;
  take(plain(text));
  set({ voice: false, error: { key: error === 'not-allowed' || error === 'service-not-allowed' ? 'micRefused' : 'micFailed' } });
}
