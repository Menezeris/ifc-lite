/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The order of work in `pdfPageRaster.worker.ts` (AIM D-305), without pdf.js so tests can drive it: a crop, which is what
 * the person looks at, pauses whole pages until it is done; whole pages go one at a time; a cancelled job stops within
 * one slice of pdf.js (15 ms).
 */

/** Region of the page scaled by `scale` (device px per PDF point), in device px of the scaled page. */
export interface RasterJob {
  id: number;
  doc: number;
  page: number;
  scale: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The whole page (base raster); a crop goes first. */
  whole: boolean;
}

export interface EngineRender {
  promise: Promise<unknown>;
  cancel(): void;
  /** pdf.js calls this between two slices; the drawing goes on once `next` runs. */
  onContinue: ((next: () => void) => void) | null;
}

export interface EngineDeps<P extends { cleanup(): unknown }, I> {
  getPage: (doc: number, page: number) => Promise<P>;
  /** Starts drawing the job onto a new canvas; `image` takes the result out of it. */
  render: (page: P, job: RasterJob) => { task: EngineRender; image: () => I };
  /** Lets messages in (a macrotask), then runs `next`. */
  yieldTo: (next: () => void) => void;
}

/** Pages of one document whose parsed operations stay in memory. */
export const KEEP_PAGES = 3;

export interface RasterEngine<I> {
  /** The image, or null when the job was cancelled. */
  raster: (job: RasterJob) => Promise<I | null>;
  cancel: (id: number) => void;
  /** Forgets the pages of a closed document. */
  close: (doc: number) => void;
}

export function createRasterEngine<P extends { cleanup(): unknown }, I>(deps: EngineDeps<P, I>): RasterEngine<I> {
  /** Crops being drawn. */
  let crops = 0;
  let paused: (() => void)[] = [];
  let pageQueue: Promise<unknown> = Promise.resolve();
  const live = new Map<number, { cancelled: boolean; task?: EngineRender }>();
  /** Recently drawn pages of each document, oldest first. */
  const pages = new Map<number, Map<number, P>>();

  const cropDone = () => {
    crops -= 1;
    if (crops > 0) return;
    const go = paused;
    paused = [];
    for (const next of go) next();
  };
  const behindCrops = (next: () => void) => { if (crops > 0) paused.push(next); else deps.yieldTo(next); };

  const keep = (doc: number, number: number, page: P) => {
    const own = pages.get(doc) ?? new Map<number, P>();
    pages.set(doc, own);
    own.delete(number);
    own.set(number, page);
    for (const [old, dropped] of own) {
      if (own.size <= KEEP_PAGES) break;
      own.delete(old);
      dropped.cleanup(); // pdf.js waits with it while the page is still drawn
    }
  };

  const draw = async (job: RasterJob, state: { cancelled: boolean; task?: EngineRender }): Promise<I | null> => {
    const page = await deps.getPage(job.doc, job.page);
    if (state.cancelled) return null;
    keep(job.doc, job.page, page);
    const { task, image } = deps.render(page, job);
    state.task = task;
    task.onContinue = job.whole ? behindCrops : deps.yieldTo;
    try {
      await task.promise;
    } catch (err) {
      if (state.cancelled) return null;
      throw err;
    }
    return state.cancelled ? null : image();
  };

  return {
    raster: (job) => {
      const state: { cancelled: boolean; task?: EngineRender } = { cancelled: false };
      live.set(job.id, state);
      let run: Promise<I | null>;
      if (job.whole) {
        run = pageQueue.then(() => (state.cancelled ? null : draw(job, state)));
        pageQueue = run.catch(() => undefined);
      } else {
        crops += 1;
        run = draw(job, state).finally(cropDone);
      }
      return run.finally(() => live.delete(job.id));
    },
    cancel: (id) => {
      const state = live.get(id);
      if (!state) return;
      state.cancelled = true;
      state.task?.cancel();
    },
    close: (doc) => { pages.delete(doc); },
  };
}
