/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The layer Reality over a digitized drawing (AIM D-413, Samuel 27 Dec): what a person drew about how the building really is. The drawing itself never
 * changes. Only state and types here, so the entry bundle pays little; reading and writing is in `realityLayer.ts`, drawing in `realityDraw.ts`, both
 * loaded with the first digitized drawing.
 */

import { create } from 'zustand';

export const REALITY_TOOLS = ['cross', 'line', 'free', 'dim', 'arrow', 'rect', 'ellipse', 'cloud'] as const;
export type RealityTool = (typeof REALITY_TOOLS)[number];
export const DICTATION_LANGUAGES = ['sk', 'cs', 'en'] as const;
export type DictationLanguage = (typeof DICTATION_LANGUAGES)[number];
/** What the host understood of dictated words (AIM lib/voice/spoken-size.ts): `rest` = the words without the size,
 * `doubt` = a denial that was probably misheard ("mení" for "není"), and the sentence read with it. */
export interface SpokenMark {
  kind: 'cross' | 'line' | 'dim' | 'arrow'; size_mm: number | null; text: string; rest: string;
  doubt?: { heard: string; meant: string; as: SpokenMark };
}

/** A point in % of the page as it is shown, origin top left. */
export interface RealityPoint { x: number; y: number }
export interface RealityShape { page: number; kind: RealityTool; points: RealityPoint[] }

export interface RealityMark extends RealityShape {
  id: string;
  /** Its number on the drawing. */
  n: number;
  document_id: string;
  /** The name of the drawing. */
  name: string;
  text: string;
  size_mm: number | null;
}

/** The layer of a package: the marks of all its drawings. */
export interface RealityLayer { package_id: string; text: string; marks: RealityMark[]; can_edit: boolean }

/** A mark being written; `id` null = a new one, `size` as it was typed. */
export interface RealityDraft extends RealityShape {
  id: string | null;
  document_id: string;
  text: string;
  size: string;
  /** Pointed at with the voice alone: the shape for each kind the words may mean. */
  shapes?: Partial<Record<RealityTool, RealityPoint[]>>;
  /** The last dictation and what the fields held before it, until something is typed over it. */
  said?: { spoken: SpokenMark; before: { text: string; size: string } };
}

export type RealityError = { key: 'needText' | 'needSize' | 'micRefused' | 'micFailed' } | { message: string };

export interface RealityState {
  /** The layer is shown; it stays on when another drawing comes to the front. */
  on: boolean;
  /** The drawing whose pane is mounted; without one the right column is Properties again. */
  docId: string | null;
  tool: RealityTool | null;
  /** The voice is on beside any tool: a drawn mark listens at once. Without a tool the words also choose the kind of the mark (AIM D-456). */
  voice: boolean;
  /** By document; null = no drawing of a package, or a host without the layer. */
  layers: Record<string, RealityLayer | null>;
  draft: RealityDraft | null;
  /** Drawn while the mark before it is not finished; it opens right after that one. */
  next: Pick<RealityDraft, 'document_id' | 'page' | 'kind' | 'points' | 'shapes'> | null;
  selected: string | null;
  /** An element clicked meanwhile shows its properties; the list keeps its place. */
  element: boolean;
  /** The text for the whole building while it is written. */
  words: string | null;
  /** The language the host listens in; null = no dictation (an older host, or a browser that does not transcribe speech). */
  mic: DictationLanguage | null;
  /** Being dictated into the mark or into the text for the whole building, with the words heard so far. */
  hearing: { into: 'draft' | 'words'; text: string; ending: boolean } | null;
  /** The text for the whole building before the last dictation into it. */
  wordsBefore: string | null;
  busy: boolean;
  error: RealityError | null;
  /** The host has no page to open the package in. */
  nowhere: boolean;
}

export const EMPTY_REALITY: RealityState = {
  on: false, docId: null, tool: null, voice: false, layers: {}, draft: null, next: null, selected: null, element: false, words: null, mic: null, hearing: null, wordsBefore: null, busy: false, error: null, nowhere: false,
};

export const useReality = create<RealityState>()(() => EMPTY_REALITY);

/** Whether a drawing has the layer for this person: a reader sees it only when there is something in it. */
export const realityShown = (layer: RealityLayer | null | undefined): layer is RealityLayer => !!layer && (layer.can_edit || layer.marks.length > 0 || layer.text !== '');
