/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Correcting the walls of a floor plan over the model (AIM D-303 step 3): the draft with its history, the chosen tool,
 * and the requests to AIM (`walls`, `walls_change`). AIM computes the rooms again and writes a new version of the model;
 * nothing changes in the loaded one here. The geometry is in `wallPlan.ts`, the drawing in `AimRoomsLayer.tsx`.
 */

import { create } from 'zustand';
import { request } from './aimDigitize.js';
import { parseSheetPage, toPlan, type SheetPage } from './sheetPlan.js';
import { parseOpenings, removeOpening, shownOpenings, tooWide, type OpeningKind } from './wallOpenings.js';
import { forgetDraft, keepDraft, keptDraft } from './wallDraftKeep.js';
import { changesOf, DEFAULT_WALL_M, draftOf, MAX_CHANGES, parseJoins, parseWalls, removeWall, tooShort, type P2, type WallDraft } from './wallPlan.js';

export type WallTool = 'select' | 'wall' | 'line' | 'join' | 'opening';

/** Where the walls are edited: over the PDF of the drawing (AIM D-321), or over the lowered storey in 3D. */
export type WallView = 'sheet' | 'scene';

/** What to say under the tools; `error` carries the words of AIM. */
export type WallNote = 'reading' | 'unread' | 'short' | 'wide' | 'many' | 'noWall' | 'unsaved' | 'restored' | null;

/**
 * Samuel 23 Dec ("realny loading bar ... či možeme dalej medzičasom robit"): after a save, the steps the server really
 * goes through, as the editor sees them: the job computes the rooms (the walls answer `busy`), then the model is built
 * and written (a newer `built.applied_at`), then it is here. No made-up percentages; `slow` when it takes too long.
 */
export type SaveStep = 'computing' | 'building' | 'done' | 'slow';
export interface SaveProgress {
  step: SaveStep;
  /** When the save was answered (ms), for the seconds shown. */
  since: number;
}

/** The last save of the walls kept by AIM, the one that can be taken back (D-321 point 10). */
export interface LastSave {
  id: string;
  at: string;
  by: string | null;
}

export function parseLastSave(raw: unknown): LastSave | null {
  const last = raw as { id?: unknown; at?: unknown; by_name?: unknown } | null | undefined;
  if (typeof last?.id !== 'string' || typeof last.at !== 'string') return null;
  return { id: last.id, at: last.at, by: typeof last.by_name === 'string' ? last.by_name : null };
}

interface WallEdit {
  documentId: string;
  rev: string;
  draft: WallDraft;
  /** Earlier drafts, the last one is where Undo goes. */
  past: readonly WallDraft[];
  view: WallView;
  /** The page of the PDF the walls lie on. */
  page: SheetPage | null;
  lastSave?: LastSave | null;
}

interface RoomsEditState {
  edit: WallEdit | null;
  /** The drawing being opened, edited or followed after a save, and where. */
  target: { documentId: string; view: WallView } | null;
  tool: WallTool;
  /** The chosen wall. */
  selected: string | null;
  /** The chosen opening; a wall and an opening are never chosen together. */
  opening: string | null;
  /** Kind of the next drawn opening. */
  openingKind: OpeningKind;
  /** Thickness of the next drawn wall (m). */
  thickness: number;
  /** Samuel 23 Dec: the lengths of the walls written on them, to compare with the dimensions of the drawing. */
  dims?: boolean;
  busy: boolean;
  note: WallNote;
  progress?: SaveProgress | null;
  error: string | null;
}

const NOTHING = { edit: null, tool: 'select' as const, selected: null, opening: null, busy: false };
export const useRoomsEdit = create<RoomsEditState>()(() => ({ ...NOTHING, target: null, openingKind: 'door', thickness: DEFAULT_WALL_M, note: null, progress: null, error: null }));

/** How long "done" stays before the usual words come back. */
const DONE_SHOWN_MS = 8000;
let doneTimer: ReturnType<typeof setTimeout> | null = null;

function finish(step: 'done' | 'slow'): void {
  const progress = useRoomsEdit.getState().progress;
  if (!progress || progress.step === 'done') return;
  useRoomsEdit.setState({ progress: { ...progress, step } });
  if (doneTimer) clearTimeout(doneTimer);
  doneTimer = step === 'done' ? setTimeout(() => {
    if (useRoomsEdit.getState().progress?.step === 'done') useRoomsEdit.setState({ progress: null });
  }, DONE_SHOWN_MS) : null;
}

/** The model with the saved walls is here (the host sent a newer view): nothing to wait for any more. */
export function roomsComputed(): void {
  finish('done');
}

/** The answer to an older question (another floor plan opened meanwhile) is not used. */
let asked = 0;

/** The drawing whose walls have changes not saved yet, null when none: they must not go without the person's word. */
export function unsavedWalls(): string | null {
  const { edit } = useRoomsEdit.getState();
  return edit && changesOf(edit.draft).length > 0 ? edit.documentId : null;
}

export function discardWalls(): void {
  asked += 1;
  forgetDraft();
  useRoomsEdit.setState({ ...NOTHING, target: null, note: null, progress: null, error: null });
}

const text = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** How long the editor waits for the rooms being computed: 4 s steps, 3 minutes at most. */
const WAIT_MS = 4000;
const WAIT_TRIES = 45;

/** A door or window asked for is this near (m) to the place the host names. */
const ASKED_M = 0.4;

/** `at` = a point of the page (points): the opening there is chosen at once (a door of step 4 of the extraction setup). */
export async function editWalls(documentId: string, view: WallView = 'scene', at?: P2): Promise<void> {
  // Samuel 24 Dec: the same drawing asked again (the page switched its layout, a step reopened it) keeps what is not saved
  const open = useRoomsEdit.getState().edit;
  if (open?.documentId === documentId && changesOf(open.draft).length > 0) {
    if (at && open.page) chooseNear(open.draft, open.page, at);
    return;
  }
  const mine = ++asked;
  useRoomsEdit.setState({ ...NOTHING, target: { documentId, view }, busy: true, note: null, progress: null, error: null });
  try {
    for (let tries = 0; ; tries += 1) {
      const got = (await request('walls', { document_id: documentId })) as { rev?: unknown; busy?: unknown; walls?: unknown; joins?: unknown; openings?: unknown; page?: unknown; last_save?: unknown };
      if (mine !== asked) return;
      if (got.busy !== true && typeof got.rev !== 'string') return useRoomsEdit.setState({ busy: false, note: 'unread' });
      if (got.busy === true || typeof got.rev !== 'string') {
        // Samuel 23 Dec: the rooms are being computed (after a save); the editor waits and opens by itself
        useRoomsEdit.setState({ busy: true, note: 'reading' });
        if (tries >= WAIT_TRIES) {
          useRoomsEdit.setState({ busy: false });
          return;
        }
        await new Promise((done) => setTimeout(done, WAIT_MS));
        if (mine !== asked) return;
        continue;
      }
      const page = parseSheetPage(got.page);
      if (view === 'sheet' && !page) return useRoomsEdit.setState({ busy: false, note: 'unread' });
      const saved = draftOf(parseWalls(got.walls), parseJoins(got.joins), parseOpenings(got.openings));
      // changes kept in the tab before the viewer loaded again come back; Undo goes to the saved walls
      const kept = keptDraft(documentId, got.rev);
      const draft = kept ?? saved;
      useRoomsEdit.setState({ busy: false, note: kept ? 'restored' : null, edit: { documentId, rev: got.rev, draft, past: kept ? [saved] : [], view, page, lastSave: parseLastSave(got.last_save) } });
      if (at && page) chooseNear(draft, page, at);
      return;
    }
  } catch (err) {
    if (mine === asked) useRoomsEdit.setState({ busy: false, error: text(err) });
  }
}

function chooseNear(draft: WallDraft, page: SheetPage, at: P2): void {
  const p = toPlan(page.affine, at);
  const [near] = shownOpenings(draft).map((o) => ({ id: o.id, d: Math.hypot(o.at[0] - p[0], o.at[1] - p[1]) })).sort((x, y) => x.d - y.d);
  if (near && near.d <= ASKED_M) useRoomsEdit.setState({ opening: near.id, selected: null });
}

/** Every step is kept in the tab, so a viewer loaded again (or the page closed by mistake) loses nothing. */
function keep(edit: WallEdit, draft: WallDraft): void {
  if (changesOf(draft).length > 0) keepDraft(edit.documentId, edit.rev, draft);
  else forgetDraft();
}

/** A step of the correction: Undo goes back to `before` (the draft at the start of a drag), or to the last draft. */
export function applyDraft(draft: WallDraft, before?: WallDraft): void {
  const { edit } = useRoomsEdit.getState();
  if (!edit) return;
  const from = before ?? edit.draft;
  if (draft === from) return;
  useRoomsEdit.setState({ edit: { ...edit, draft, past: [...edit.past, from] }, note: null, error: null });
  keep(edit, draft);
}

/** The draft while a wall is dragged: shown, not a step yet. */
export function previewDraft(draft: WallDraft): void {
  const { edit } = useRoomsEdit.getState();
  if (edit) useRoomsEdit.setState({ edit: { ...edit, draft } });
}

export function undoWalls(): void {
  const { edit, selected, opening } = useRoomsEdit.getState();
  const last = edit?.past.at(-1);
  if (!edit || !last) return;
  // what is chosen stays chosen while the earlier draft has it: a value is often corrected again right after a step back
  const kept = { selected: last.walls.some((w) => w.key === selected) ? selected : null, opening: last.openings?.some((o) => o.id === opening && !o.gone) ? opening : null };
  useRoomsEdit.setState({ edit: { ...edit, draft: last, past: edit.past.slice(0, -1) }, ...kept, note: null, error: null });
  keep(edit, last);
}

/** A follow of a save gives up after this long and says so (the job and the build go on on the server). */
const FOLLOW_MAX_MS = 6 * 60 * 1000;

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const appliedAt = (raw: unknown): string | null => {
  const built = (raw as { state?: { built?: { applied_at?: unknown } | null } } | null)?.state?.built;
  return typeof built?.applied_at === 'string' ? built.applied_at : null;
};

/**
 * Follows a saved change until the model with the new rooms is here. The `wip` request also has AIM build when due and
 * reloads the models once a newer version is written (viewer-passport.ts), so the person needs no F5; a newer view of
 * the host (roomsComputed) ends it as well.
 */
async function followSave(documentId: string, builtBefore: string | null, mine: number): Promise<void> {
  const t0 = Date.now();
  while (mine === asked) {
    await sleep(WAIT_MS);
    const progress = useRoomsEdit.getState().progress;
    if (mine !== asked || !progress || progress.step === 'done') return;
    if (Date.now() - t0 > FOLLOW_MAX_MS) return finish('slow');
    try {
      if (progress.step === 'computing') {
        const got = (await request('walls', { document_id: documentId })) as { rev?: unknown; busy?: unknown };
        if (mine === asked && got.busy !== true && typeof got.rev === 'string') {
          useRoomsEdit.setState({ progress: { ...progress, step: 'building' } });
        }
      } else {
        const at = appliedAt(await request('wip', { document_id: documentId }));
        if (mine === asked && at && at !== builtBefore) finish('done');
      }
    } catch {
      /* a failed look is tried again at the next step; the job does not depend on it */
    }
  }
}

/** Sends a change of the saved walls and follows it until the model with it is here; `builtBefore` = when the shown model was built. */
async function send(edit: WallEdit, change: Record<string, unknown>, builtBefore: string | null): Promise<void> {
  const mine = asked;
  useRoomsEdit.setState({ busy: true, note: null, error: null });
  try {
    await request('walls_change', { document_id: edit.documentId, ...change });
    forgetDraft();
    if (mine === asked) {
      useRoomsEdit.setState({ ...NOTHING, note: null, progress: { step: 'computing', since: Date.now() } });
      void followSave(edit.documentId, builtBefore, mine);
    }
  } catch (err) {
    // the draft stays, so what the person drew is not lost
    if (mine === asked) useRoomsEdit.setState({ busy: false, error: text(err) });
  }
}

export async function saveWalls(builtBefore: string | null = null): Promise<void> {
  const { edit, busy } = useRoomsEdit.getState();
  if (!edit || busy) return;
  const changes = changesOf(edit.draft);
  if (changes.length === 0) return discardWalls();
  if (tooShort(edit.draft)) return useRoomsEdit.setState({ note: 'short' });
  if (tooWide(edit.draft)) return useRoomsEdit.setState({ note: 'wide' });
  if (changes.length > MAX_CHANGES) return useRoomsEdit.setState({ note: 'many' });
  await send(edit, { rev: edit.rev, changes }, builtBefore);
}

/** Takes the last save back, never over changes not saved yet; AIM refuses when somebody saved meanwhile. */
export async function undoLastSave(builtBefore: string | null = null): Promise<void> {
  const { edit, busy } = useRoomsEdit.getState();
  if (!edit?.lastSave || busy || changesOf(edit.draft).length > 0) return;
  await send(edit, { undo: edit.lastSave.id }, builtBefore);
}

/** The chosen wall goes away. */
export function dropWall(key: string): void {
  const draft = useRoomsEdit.getState().edit?.draft;
  if (!draft) return;
  applyDraft(removeWall(draft, key));
  useRoomsEdit.setState({ selected: null });
}

/** The chosen opening goes away; its wall closes there. */
export function dropOpening(id: string): void {
  const draft = useRoomsEdit.getState().edit?.draft;
  if (!draft) return;
  applyDraft(removeOpening(draft, id));
  useRoomsEdit.setState({ opening: null });
}
