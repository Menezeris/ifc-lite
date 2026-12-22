/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Drawing first, models after it (AIM D-305, Samuel 22 Dec): parsing a model keeps the main thread busy for seconds, so
 * a drawing opened meanwhile stayed blank until the models were in. The model loaders (`autoloadModels.ts`,
 * `modelsSet.ts`) wait here before each parse; downloads run on. A page counts as drawn once no raster runs and none
 * started for a moment (the pane settles its width and rasters again). The wait is bounded, so a broken document never
 * holds the models. A model that is already being parsed is not interrupted.
 */

/** Longest wait of the models for a drawing. */
export const DOC_FIRST_MAX_MS = 8000;
/** Quiet time after the last raster; longer than the width debounce of PdfDocumentView (200 ms). */
export const DOC_FIRST_SETTLE_MS = 350;

/** The host's `?doc_first=1`: the page opens a document, so the autoload waits even before DOCUMENT_OPEN arrives. */
const DOC_FIRST_PARAM = 'doc_first';

export interface DocFirst {
  /** The host opens this document (null = it will, the id is not known yet). */
  request: (docId: string | null) => void;
  /** A page raster of the document starts; call the result when it is on screen or failed. */
  drawing: (docId: string) => () => void;
  /** The document will not be drawn (closed or failed). */
  drop: (docId: string) => void;
  /** Resolves when no requested document waits to be drawn. */
  settled: () => Promise<void>;
}

export function createDocFirst(maxMs = DOC_FIRST_MAX_MS, settleMs = DOC_FIRST_SETTLE_MS): DocFirst {
  let wait: { docId: string | null; running: number; done: Promise<void>; finish: () => void; quiet?: ReturnType<typeof setTimeout> } | null = null;

  const request = (docId: string | null) => {
    if (wait) {
      if (wait.docId !== docId) {
        clearTimeout(wait.quiet);
        wait.docId = docId;
        wait.running = 0;
      }
      return;
    }
    let resolve = () => {};
    const done = new Promise<void>((r) => { resolve = r; });
    const finish = () => {
      clearTimeout(limit);
      clearTimeout(wait?.quiet);
      wait = null;
      resolve();
    };
    const limit = setTimeout(finish, maxMs);
    wait = { docId, running: 0, done, finish };
  };

  return {
    request,
    drawing: (docId) => {
      const mine = wait;
      if (!mine || mine.docId !== docId) return () => {};
      clearTimeout(mine.quiet);
      mine.running += 1;
      let ended = false;
      return () => {
        if (ended || wait !== mine || mine.docId !== docId) return;
        ended = true;
        mine.running -= 1;
        if (mine.running === 0) mine.quiet = setTimeout(mine.finish, settleMs);
      };
    },
    drop: (docId) => { if (wait?.docId === docId) wait.finish(); },
    settled: async () => { while (wait) await wait.done; },
  };
}

export const docFirst = createDocFirst();
if (typeof window !== 'undefined' && new URLSearchParams(window.location?.search ?? '').get(DOC_FIRST_PARAM) === '1') docFirst.request(null);
