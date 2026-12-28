/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The check of a model of the drawing agent, in the viewer (AIM D-405, Samuel 27 Dec): what waits in the project, and what of it is open.
 * Only state and types, so the ribbon button and the Properties panel cost the entry bundle little; what reads and writes is in `aimModelCheck.ts`,
 * loaded with the first announcement of a host that has the check.
 */

import { create } from 'zustand';

export type CheckStatus = 'queued' | 'running' | 'checking' | 'review' | 'approved' | 'failed' | 'cancelled' | 'rejected';

/** A run of the agent somebody waits for: a model to check, a correction the agent works on, or the approved model of its package (AIM D-419). */
export interface CheckWaiting {
  id: string;
  package_id: string;
  package: string;
  discipline: string;
  /** The code of the model it becomes, and of the building it is looked at in. */
  model: string;
  beside: string | null;
  parent_id: string | null;
  status: CheckStatus;
  /** Questions nobody answered yet. */
  open: number;
  remarks: number;
  /** Everything without a yes: questions, requested changes and remarks (AIM D-414). */
  left?: number;
  created_at?: string;
  /** When the approved model was written into the project (AIM D-419). */
  approved_at?: string | null;
  /** `edit` = answers and remarks, `build` = the approval; a correction needs both. */
  can: { edit: boolean; build: boolean };
}

export interface CheckOption { text: string; /** This is how the model has it. */ model: boolean }
/** A place on a drawing; `box` = [x0, y0, x1, y1] in parts of the page. */
export interface CheckSource { document_id: string; page: number; box?: [number, number, number, number] }

/** later = to be verified later: an answer, but no yes (AIM D-414). */
export type CheckVerdict = 'ok' | 'fix' | 'later';

export interface CheckQuestion {
  id: string;
  /** What the check of the platform found. */
  code?: string;
  text: string;
  /** choice = the agent chose by itself, nobody has to look at it closely. */
  kind?: 'choice';
  guids?: string[];
  evidence?: Array<{ text: string; guids: string[] }>;
  options?: CheckOption[];
  source?: CheckSource[];
  answer?: { verdict: CheckVerdict; note: string } | null;
}

/** `guid` = one element, `guids` = several at once (AIM D-411), neither = the whole model. */
export interface CheckRemark { id: string; text: string; guid?: string; guids?: string[]; name?: string }
export const remarkGuids = (r: Pick<CheckRemark, 'guid' | 'guids'>): string[] => r.guids ?? (r.guid ? [r.guid] : []);

/**
 * Requests somebody should look at before a paid correction (AIM D-411), found by the platform without AI. `same` = requests about the same
 * elements, `kept` = a request about elements another answer keeps as they are, `unclear` = an answer that does not say what is to change.
 * `ids` = the answers and remarks; the first one of `kept` is the request.
 */
export interface CheckHint { kind: 'same' | 'kept' | 'unclear'; ids: string[] }

export interface CheckChange {
  change: 'added' | 'removed' | 'changed';
  guid: string;
  class: string;
  name: string | null;
  storey: string | null;
  fields?: Array<{ key: string; from: unknown; to: unknown; count?: number }>;
  /** The points of the request it belongs to; none = nobody asked for it. */
  for: number[];
}

/** What a correction changed, compared by the platform and not said by the agent. */
export interface CheckCompare {
  failed?: true;
  points?: Array<{ n: number; text?: string; note?: string; name?: string; guids?: string[]; state: string | null; said: string; changed: number }>;
  changes?: CheckChange[];
  outside?: number;
  more?: number;
}

export interface CheckRun {
  id: string;
  parent_id: string | null;
  status: CheckStatus;
  model: string;
  spent_usd: number;
  progress: Array<{ at: string; text: string }>;
  checks: { schema_errors?: string[]; compare?: CheckCompare } | null;
  questions: CheckQuestion[];
  remarks: CheckRemark[];
  hints?: CheckHint[];
  error: string | null;
  cancel_requested: boolean;
  documents: Array<{ id: string; name: string }>;
  intake: { status: string; error: string | null; applied_at: string | null } | null;
  created_at: string;
  started_at: string | null;
}

export interface CheckEstimate { usd: [number, number]; minutes: [number, number]; measured: boolean }

/** A point of the next correction from the layer Reality over the drawings (AIM D-413); without `mark` the text for the whole building. */
export interface CheckNews { name?: string; note: string; gone?: true; mark?: { kind: 'cross' | 'line' | 'free' | 'dim' | 'arrow'; size_mm?: number | null } }

export interface CheckPackage {
  /** The deployment can run the agent. */
  available: boolean;
  choices: { models?: string[]; corrections?: Record<string, CheckEstimate> };
  /** What people drew over the drawings; `news` = what of it this model does not have. Absent on a host without the layer. */
  reality?: { news?: CheckNews[] };
  /** The one to decide about is first. */
  runs: CheckRun[];
}

export type CheckTab = 'changes' | 'questions' | 'remarks' | 'drawings';

export interface ModelCheckState {
  /** The host has the check (`model_check` in HOST_ACTIONS). */
  announced: boolean;
  waits: CheckWaiting[];
  /** The host can open Drawing digitization, so the button is there also with no run at all (AIM D-419). */
  page: boolean;
  /** The deployment can run the agent, so a correction can be started. */
  available: boolean;
  /** What was read of each package. */
  packages: Record<string, CheckPackage>;
  /**
   * The package whose model the ribbon and the drawings belong to (AIM D-458): the one the person chose, while its model is in the scene, else the nearest
   * one. It outlives the panel, and a click on an element of another model does not change it. null = nothing points at one.
   */
  current: string | null;
  /** Goes up when a model comes to the scene or leaves it: what says whether a model is there renders again. */
  scene: number;
  /** The package whose model was asked for and is not in the scene yet. */
  loading: string | null;
  /** The list stands in the right column instead of Properties. */
  open: boolean;
  /** Its package; null = more models wait and one is to be picked. */
  packageId: string | null;
  /** The package as it was when opened, kept when it no longer waits (approved, given back). */
  opened: CheckWaiting | null;
  /** The model was opened, or seen since, before its approval: the scene shows its draft and the check ends with the approval. */
  draft: boolean;
  /** An element clicked while the list is open shows its properties; the list keeps its place. */
  view: 'list' | 'element';
  tab: CheckTab | null;
  /** The question whose elements were shown last. */
  question: string | null;
  /** Unsaved words, so that a click on another element does not lose them. */
  drafts: Record<string, string>;
  /** The AI model picked for the next correction; null = the recommended one. */
  aiModel: string | null;
  busy: boolean;
  error: string | null;
}

export const EMPTY_CHECK: ModelCheckState = {
  announced: false, waits: [], page: false, available: false, packages: {}, current: null, loading: null, scene: 0, open: false, packageId: null, opened: null, draft: false, view: 'list', tab: null, question: null,
  drafts: {}, aiModel: null, busy: false, error: null,
};

export const useModelCheck = create<ModelCheckState>()(() => EMPTY_CHECK);

const WORKS: ReadonlySet<CheckStatus> = new Set(['queued', 'running', 'checking']);
export const checkWorks = (run: { status: CheckStatus }): boolean => WORKS.has(run.status);

/** Approved with nothing open: it is on the list and nobody waits for it (AIM D-419). */
export const checkRests = (w: CheckWaiting): boolean => w.status === 'approved' && (w.left ?? 0) === 0;

/** How much of it is there to decide: of an approved model everything that stayed open. */
export const checkCount = (w: CheckWaiting): number => (w.status === 'approved' ? (w.left ?? 0) : w.open);

/** What can be looked at: a finished model, or a correction of one. The first run of a package has no model to look at yet. */
export const checkShown = (waits: readonly CheckWaiting[]): CheckWaiting[] => waits.filter((w) => w.parent_id !== null || !checkWorks(w));

/** A row of the choice of models stands for a first run: there is no model of it yet, only its page. */
export const firstRun = (w: CheckWaiting): boolean => w.parent_id === null && checkWorks(w);

/** The questions as they are numbered on the list: what the drawings left open first, then what the agent chose by itself. */
export function numbered(run: CheckRun): Array<CheckQuestion & { n: number }> {
  return [...run.questions.filter((q) => q.kind !== 'choice'), ...run.questions.filter((q) => q.kind === 'choice')].map((q, i) => ({ ...q, n: i + 1 }));
}

let logic: Promise<typeof import('./aimModelCheck.js')> | null = null;
/** The logic, once: the ribbon, the bridge and the panels share it. */
export const withModelCheck = <T>(run: (m: typeof import('./aimModelCheck.js')) => T | Promise<T>): Promise<T> =>
  (logic ??= import('./aimModelCheck.js')).then(run);

/** HOST_ACTIONS says whether the host has the check; without a host nothing of it stays. */
export function announceModelCheck(announced: boolean): void {
  if (!announced && !useModelCheck.getState().announced) return;
  void withModelCheck((m) => m.setAnnounced(announced)).catch((err: unknown) => console.warn('[aim-bridge] model check failed', err));
}
