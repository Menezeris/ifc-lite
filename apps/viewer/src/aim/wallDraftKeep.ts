/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Unsaved wall changes kept in the tab (Samuel 24 Dec: a moved wall was lost when the page switched from Split to
 * Model only and the viewer loaded again). The draft goes to sessionStorage at every step and comes back when the
 * walls of the same drawing open again at the same version; a version saved meanwhile drops it.
 */

import type { WallDraft } from './wallPlan.js';

const KEY = 'aim.walls.unsaved';

interface Kept {
  documentId: string;
  rev: string;
  draft: WallDraft;
}

function store(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function keepDraft(documentId: string, rev: string, draft: WallDraft): void {
  try {
    store()?.setItem(KEY, JSON.stringify({ documentId, rev, draft } satisfies Kept));
  } catch {
    /* a full or closed storage keeps nothing; the draft stays in memory */
  }
}

export function forgetDraft(): void {
  try {
    store()?.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
}

function read(): Kept | null {
  try {
    const raw = store()?.getItem(KEY);
    if (!raw) return null;
    const kept = JSON.parse(raw) as Partial<Kept>;
    const d = kept.draft as Partial<WallDraft> | undefined;
    if (typeof kept.documentId !== 'string' || typeof kept.rev !== 'string' || !d || !Array.isArray(d.walls) || !Array.isArray(d.from) || typeof d.next !== 'number') return null;
    return kept as Kept;
  } catch {
    return null;
  }
}

/** The drawing with kept changes, null when none. */
export function keptDocument(): string | null {
  return read()?.documentId ?? null;
}

/** The kept draft of this drawing at this version; a kept draft of an older version is dropped (the walls changed since). */
export function keptDraft(documentId: string, rev: string): WallDraft | null {
  const kept = read();
  if (!kept || kept.documentId !== documentId) return null;
  if (kept.rev !== rev) {
    forgetDraft();
    return null;
  }
  return kept.draft;
}
