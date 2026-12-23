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
import { changesOf, DEFAULT_WALL_M, draftOf, MAX_CHANGES, parseJoins, parseWalls, removeWall, tooShort, type WallDraft } from './wallPlan.js';

export type WallTool = 'select' | 'wall' | 'line' | 'join';

/** What to say under the tools; `error` carries the words of AIM. */
export type WallNote = 'reading' | 'saved' | 'short' | 'many' | null;

interface WallEdit {
  documentId: string;
  rev: string;
  draft: WallDraft;
  /** Earlier drafts, the last one is where Undo goes. */
  past: readonly WallDraft[];
}

interface RoomsEditState {
  edit: WallEdit | null;
  tool: WallTool;
  /** The chosen wall. */
  selected: string | null;
  /** Thickness of the next drawn wall (m). */
  thickness: number;
  /** Samuel 23 Dec: the lengths of the walls written on them, to compare with the dimensions of the drawing. */
  dims?: boolean;
  busy: boolean;
  note: WallNote;
  error: string | null;
}

const NOTHING = { edit: null, tool: 'select' as const, selected: null, busy: false };
export const useRoomsEdit = create<RoomsEditState>()(() => ({ ...NOTHING, thickness: DEFAULT_WALL_M, note: null, error: null }));

/** The model with the saved walls is here: nothing to wait for any more. */
export function roomsComputed(): void {
  if (useRoomsEdit.getState().note === 'saved') useRoomsEdit.setState({ note: null });
}

/** The answer to an older question (another floor plan opened meanwhile) is not used. */
let asked = 0;

export function discardWalls(): void {
  asked += 1;
  useRoomsEdit.setState({ ...NOTHING, note: null, error: null });
}

const text = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** How long the editor waits for the rooms being computed: 4 s steps, 3 minutes at most. */
const WAIT_MS = 4000;
const WAIT_TRIES = 45;

export async function editWalls(documentId: string): Promise<void> {
  const mine = ++asked;
  useRoomsEdit.setState({ ...NOTHING, busy: true, note: null, error: null });
  try {
    for (let tries = 0; ; tries += 1) {
      const got = (await request('walls', { document_id: documentId })) as { rev?: unknown; busy?: unknown; walls?: unknown; joins?: unknown };
      if (mine !== asked) return;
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
      useRoomsEdit.setState({ busy: false, note: null, edit: { documentId, rev: got.rev, draft: draftOf(parseWalls(got.walls), parseJoins(got.joins)), past: [] } });
      return;
    }
  } catch (err) {
    if (mine === asked) useRoomsEdit.setState({ busy: false, error: text(err) });
  }
}

/** A step of the correction: Undo goes back to `before` (the draft at the start of a drag), or to the last draft. */
export function applyDraft(draft: WallDraft, before?: WallDraft): void {
  const { edit } = useRoomsEdit.getState();
  if (!edit) return;
  const from = before ?? edit.draft;
  if (draft === from) return;
  useRoomsEdit.setState({ edit: { ...edit, draft, past: [...edit.past, from] }, note: null, error: null });
}

/** The draft while a wall is dragged: shown, not a step yet. */
export function previewDraft(draft: WallDraft): void {
  const { edit } = useRoomsEdit.getState();
  if (edit) useRoomsEdit.setState({ edit: { ...edit, draft } });
}

export function undoWalls(): void {
  const { edit } = useRoomsEdit.getState();
  const last = edit?.past.at(-1);
  if (!edit || !last) return;
  useRoomsEdit.setState({ edit: { ...edit, draft: last, past: edit.past.slice(0, -1) }, selected: null, note: null, error: null });
}

export async function saveWalls(): Promise<void> {
  const { edit, busy } = useRoomsEdit.getState();
  if (!edit || busy) return;
  const changes = changesOf(edit.draft);
  if (changes.length === 0) return discardWalls();
  if (tooShort(edit.draft)) return useRoomsEdit.setState({ note: 'short' });
  if (changes.length > MAX_CHANGES) return useRoomsEdit.setState({ note: 'many' });
  const mine = asked;
  useRoomsEdit.setState({ busy: true, note: null, error: null });
  try {
    await request('walls_change', { document_id: edit.documentId, rev: edit.rev, changes });
    if (mine === asked) useRoomsEdit.setState({ ...NOTHING, note: 'saved' });
  } catch (err) {
    // the draft stays, so what the person drew is not lost
    if (mine === asked) useRoomsEdit.setState({ busy: false, error: text(err) });
  }
}

/** The chosen wall goes away. */
export function dropWall(key: string): void {
  const draft = useRoomsEdit.getState().edit?.draft;
  if (!draft) return;
  applyDraft(removeWall(draft, key));
  useRoomsEdit.setState({ selected: null });
}
