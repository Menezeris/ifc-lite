/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM 15 Dec (Samuel: switching between open PDFs and opening another one is very slow): the document tab mounted
 * only the active PDF and destroyed the pdf.js document of every tab it left, so each switch downloaded and parsed
 * the file again (Range requests, `disableAutoFetch`). The last few documents now stay open after their tab is
 * left: a switch back reuses the parsed document and its loaded ranges. A document is destroyed only when it falls
 * out of the cache and no tab holds it.
 */

export interface Destroyable {
  loadingTask: { destroy(): Promise<void> | void };
}

interface Entry<D extends Destroyable> {
  doc: Promise<D>;
  holders: number;
  lastUsed: number;
}

export interface PdfDocCache<D extends Destroyable> {
  /** The document of `url`, opened once; call `release` when the view is done with it. */
  acquire(url: string): { doc: Promise<D>; release: () => void };
  /** Urls of documents kept (for tests). */
  keys(): string[];
}

/** How many documents no tab shows stay open. */
export const KEEP_IDLE_DOCS = 4;

export function createPdfDocCache<D extends Destroyable>(
  open: (url: string) => Promise<D>,
  keepIdle = KEEP_IDLE_DOCS,
  now: () => number = () => Date.now(),
): PdfDocCache<D> {
  const entries = new Map<string, Entry<D>>();
  let tick = 0;
  const stamp = () => now() * 1000 + (tick++ % 1000);

  const destroy = (entry: Entry<D>) => {
    void entry.doc.then((d) => d.loadingTask.destroy()).catch(() => {});
  };

  const trim = () => {
    const idle = [...entries.entries()].filter(([, e]) => e.holders === 0).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    while (idle.length > keepIdle) {
      const [url, entry] = idle.shift()!;
      entries.delete(url);
      destroy(entry);
    }
  };

  return {
    acquire(url) {
      let entry = entries.get(url);
      if (!entry) {
        entry = { doc: open(url), holders: 0, lastUsed: stamp() };
        entries.set(url, entry);
        // A failed open is not kept: the next tab tries again.
        entry.doc.catch(() => {
          if (entries.get(url) === entry) entries.delete(url);
        });
      }
      entry.holders += 1;
      entry.lastUsed = stamp();
      const held = entry;
      let released = false;
      return {
        doc: held.doc,
        release: () => {
          if (released) return;
          released = true;
          held.holders = Math.max(0, held.holders - 1);
          held.lastUsed = stamp();
          if (entries.get(url) !== held) {
            if (held.holders === 0) destroy(held);
            return;
          }
          trim();
        },
      };
    },
    keys: () => [...entries.keys()],
  };
}
