/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Joins the short lines of a CAD drawing (AIM D-305). A plan plots every line as a path of its own: the roof plan of OCB
 * has 567 000 of them, and pdf.js keeps three objects per path (about 1.5 GB) and strokes each one again for every raster.
 * Lines that follow each other with nothing in between share colour, width and dash, so they are stroked as one path:
 * the same picture with a tenth of the work and a third of the memory. Only opaque strokes are joined; a page that sets
 * transparency or a blend mode keeps the rest of its paths as they are, because overlapping lines would come out lighter.
 */

/** Operation codes of pdf.js (`OPS`), checked against the installed version by the test. */
export const PDF_OPS = { constructPath: 91, stroke: 20, setGState: 9 } as const;
/** Lines in one path: enough to save the memory, few enough that a crop skips most of them. */
export const JOINED_LINES = 128;

/** What the pdf.js worker sends of a page, piece by piece. */
export interface OperatorChunk {
  fnArray: number[];
  argsArray: unknown[];
  length: number;
  lastChunk: boolean;
}

/** `constructPath` arguments: the paint operation, the segments, the bounding box. */
type PathArgs = [number, [Float32Array], ArrayLike<number>];

function joinable(fn: number, args: unknown): args is PathArgs {
  if (fn !== PDF_OPS.constructPath || !Array.isArray(args) || args[0] !== PDF_OPS.stroke) return false;
  return Array.isArray(args[1]) && args[1][0] instanceof Float32Array && !!args[2];
}

/** A graphics state after which overlapping strokes no longer paint the same joined and apart. */
function translucent(args: unknown): boolean {
  const states = Array.isArray(args) && Array.isArray(args[0]) ? (args[0] as unknown[]) : [];
  return states.some((s) => Array.isArray(s) && ((s[0] === 'CA' && s[1] !== 1) || (s[0] === 'BM' && s[1] !== 'source-over' && s[1] !== 'Normal')));
}

function join(run: PathArgs[]): PathArgs {
  if (run.length === 1) return run[0];
  const segments = new Float32Array(run.reduce((n, args) => n + args[1][0].length, 0));
  const box = new Float32Array([Infinity, Infinity, -Infinity, -Infinity]);
  let at = 0;
  for (const [, [path], b] of run) {
    segments.set(path, at);
    at += path.length;
    box[0] = Math.min(box[0], b[0]);
    box[1] = Math.min(box[1], b[1]);
    box[2] = Math.max(box[2], b[2]);
    box[3] = Math.max(box[3], b[3]);
  }
  return [PDF_OPS.stroke, [segments], box];
}

/** Joins the lines of one page as its pieces arrive (transparency found in one piece holds for the next ones). */
export function createLineJoiner(): <C extends OperatorChunk>(chunk: C) => C {
  let opaque = true;
  return (chunk) => {
    if (!opaque) return chunk;
    const fnArray: number[] = [];
    const argsArray: unknown[] = [];
    let run: PathArgs[] = [];
    const flush = () => {
      if (run.length === 0) return;
      fnArray.push(PDF_OPS.constructPath);
      argsArray.push(join(run));
      run = [];
    };
    for (let i = 0; i < chunk.length; i++) {
      const fn = chunk.fnArray[i];
      const args = chunk.argsArray[i];
      if (opaque && joinable(fn, args)) {
        run.push(args);
        if (run.length === JOINED_LINES) flush();
        continue;
      }
      flush();
      if (fn === PDF_OPS.setGState && translucent(args)) opaque = false;
      fnArray.push(fn);
      argsArray.push(args);
    }
    flush();
    return { ...chunk, fnArray, argsArray, length: fnArray.length };
  };
}

interface PageInternals { _renderPageChunk?: (chunk: OperatorChunk, state: object) => void }

/**
 * Joins the lines of a pdf.js page before they are kept. pdf.js has no option for it, so this wraps the method that takes
 * the pieces in; if a later version renames it, the page draws as before, only slower.
 */
export function joinPageLines<P extends object>(page: P): P {
  const target = page as P & PageInternals;
  if (typeof target._renderPageChunk !== 'function' || Object.hasOwn(target, '_renderPageChunk')) return page;
  const take = target._renderPageChunk;
  const joiners = new WeakMap<object, ReturnType<typeof createLineJoiner>>();
  target._renderPageChunk = function (this: unknown, chunk, state) {
    let joiner = joiners.get(state);
    if (!joiner) joiners.set(state, (joiner = createLineJoiner()));
    take.call(this, joiner(chunk), state);
  };
  return page;
}
