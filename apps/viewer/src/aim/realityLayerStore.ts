/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The layer Reality over a drawing (AIM D-413, Samuel 27 Dec; every drawing since D-462): what a person drew about how the building really is. The drawing itself never
 * changes. Only state and types here, so the entry bundle pays little; reading and writing is in `realityLayer.ts`, drawing in `realityDraw.ts`, both
 * loaded with the first drawing.
 */

import { create } from 'zustand';
import type { ElementOption } from './realityElements.js';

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

/** The layer of a package: the marks of all its drawings. Without a package (AIM D-462) the marks of one drawing, which wait to become a change. */
export interface RealityLayer { package_id: string | null; text: string; marks: RealityMark[]; can_edit: boolean }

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

/** Why the building differs (AIM lib/bcf/change.ts): rebuilt, a wrong model or drawing, built wrong, nobody knows. */
export const CHANGE_REASONS = ['change', 'correction', 'defect', 'unknown'] as const;
export type ChangeReason = (typeof CHANGE_REASONS)[number];

/** Whether the person may make a change of the drawing, today's day of the project, and the topic the drawing was opened for. */
export interface ChangeOffer { can_make: boolean; day: string | null; into: { id: string; ref: string; /** the topic already says why it differs */ reason?: string | null } | null }

/** A change being written from the marks of the open drawing (AIM D-462). */
export interface ChangeForm {
  document_id: string;
  /** Ids of the marks that go with it. */
  marks: string[];
  /** null = still looking for them. */
  options: ElementOption[] | null;
  /** Selected in 3D meanwhile and not in the list. */
  picked: ElementOption[];
  reason: ChangeReason | null;
  day: string;
  text: string;
  /** The text before the last dictation into it. */
  textBefore: string | null;
}

export type DictateInto = 'draft' | 'words' | 'change';

export type RealityError = { key: 'needText' | 'needSize' | 'needElement' | 'needReason' | 'needMark' | 'micRefused' | 'micFailed' } | { message: string };

export interface RealityState {
  /** The layer is shown; it stays on when another drawing comes to the front. */
  on: boolean;
  /** The drawing whose pane is mounted; without one the right column is Properties again. */
  docId: string | null;
  tool: RealityTool | null;
  /** The voice is on beside any tool: a drawn mark listens at once. Without a tool the words also choose the kind of the mark (AIM D-456). */
  voice: boolean;
  /** By document; null = nothing to draw for this person, or a host without the layer. */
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
  hearing: { into: DictateInto; text: string; ending: boolean } | null;
  /** The text for the whole building before the last dictation into it. */
  wordsBefore: string | null;
  offers: Record<string, ChangeOffer | null>;
  form: ChangeForm | null;
  /** The change just made, until something else is drawn. */
  made: { id: string; ref: string; into: boolean; document_id: string } | null;
  /** The platform asked to draw on this drawing before its pane was there. */
  wanted: string | null;
  busy: boolean;
  error: RealityError | null;
  /** The host has no page to open the package in. */
  nowhere: boolean;
}

export const EMPTY_REALITY: RealityState = {
  on: false, docId: null, tool: null, voice: false, layers: {}, draft: null, next: null, selected: null, element: false, words: null, mic: null, hearing: null, wordsBefore: null, offers: {}, form: null, made: null, wanted: null, busy: false, error: null, nowhere: false,
};

export const useReality = create<RealityState>()(() => EMPTY_REALITY);

/** Whether a drawing has the layer for this person: a reader sees it only when there is something in it. */
export const realityShown = (layer: RealityLayer | null | undefined): layer is RealityLayer => !!layer && (layer.can_edit || layer.marks.length > 0 || layer.text !== '');
