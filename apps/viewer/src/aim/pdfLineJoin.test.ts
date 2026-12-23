/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createLineJoiner, joinPageLines, JOINED_LINES, PDF_OPS, type OperatorChunk } from './pdfLineJoin.js';

const line = (x: number, op: number = OPS.stroke): unknown[] => [op, [new Float32Array([0, x, 0, 1, x, 5])], new Float32Array([x, 0, x, 5])];
const chunk = (...ops: [number, unknown][]): OperatorChunk => ({ fnArray: ops.map((o) => o[0]), argsArray: ops.map((o) => o[1]), length: ops.length, lastChunk: false });
const path = (args: unknown[]): [number, unknown] => [OPS.constructPath, args];

/** A one-page PDF with three lines and a filled square. */
function drawing(): Uint8Array {
  const content = '1 0 m 1 5 l S 2 0 m 2 5 l S 3 0 m 3 5 l S 0 0 9 9 re f';
  return new TextEncoder().encode(`%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]/Contents 4 0 R>> endobj
4 0 obj <</Length ${content.length}>> stream
${content}
endstream endobj
trailer <</Root 1 0 R>>`);
}

it('the installed pdf.js keeps the joined lines', async () => {
  assert.deepEqual(PDF_OPS, { constructPath: OPS.constructPath, stroke: OPS.stroke, setGState: OPS.setGState });
  const task = getDocument({ data: drawing(), verbosity: 0 });
  const page = joinPageLines(await (await task.promise).getPage(1));
  const { fnArray, argsArray } = await page.getOperatorList();
  const paths = argsArray.filter((_: unknown, i: number) => fnArray[i] === OPS.constructPath) as [number, [Float32Array], Float32Array][];
  assert.deepEqual(paths.map((a) => a[0]), [OPS.stroke, OPS.fill]);
  assert.deepEqual([...paths[0][1][0]], [0, 1, 0, 1, 1, 5, 0, 2, 0, 1, 2, 5, 0, 3, 0, 1, 3, 5]);
  await task.destroy();
});

it('joins lines that follow each other, in order, with a common box', () => {
  const out = createLineJoiner()(chunk(path(line(1)), path(line(2)), path(line(3)), [OPS.setLineWidth, [2]], path(line(9))));
  assert.deepEqual(out.fnArray, [OPS.constructPath, OPS.setLineWidth, OPS.constructPath]);
  assert.equal(out.length, 3);
  const [op, [segments], box] = out.argsArray[0] as [number, [Float32Array], Float32Array];
  assert.equal(op, OPS.stroke);
  assert.deepEqual([...segments], [0, 1, 0, 1, 1, 5, 0, 2, 0, 1, 2, 5, 0, 3, 0, 1, 3, 5]);
  assert.deepEqual([...box], [1, 0, 3, 5]);
});

it('leaves fills and clips alone and cuts long runs', () => {
  const fills = chunk(path(line(1, OPS.fill)), path(line(2, OPS.fill)), path(line(3, OPS.endPath)));
  assert.deepEqual(createLineJoiner()(fills).argsArray, fills.argsArray);
  const many = chunk(...Array.from({ length: JOINED_LINES + 1 }, (_, i) => path(line(i))));
  assert.equal(createLineJoiner()(many).length, 2);
});

it('stops at transparency, also for the pieces after it', () => {
  const joiner = createLineJoiner();
  const out = joiner(chunk(path(line(1)), path(line(2)), [OPS.setGState, [[['CA', 0.5]]]], path(line(3)), path(line(4))));
  assert.deepEqual(out.fnArray, [OPS.constructPath, OPS.setGState, OPS.constructPath, OPS.constructPath]);
  assert.equal(joiner(chunk(path(line(5)), path(line(6)))).length, 2);
  assert.equal(createLineJoiner()(chunk([OPS.setGState, [[['CA', 1], ['SMask', false]]]], path(line(1)), path(line(2)))).length, 2);
});

it('wraps a page once', () => {
  const taken: number[] = [];
  class Page { _renderPageChunk(c: OperatorChunk) { taken.push(c.length); } }
  const page = new Page();
  joinPageLines(joinPageLines(page));
  (page as unknown as { _renderPageChunk(c: OperatorChunk, s: object): void })._renderPageChunk(chunk(path(line(1)), path(line(2))), {});
  assert.deepEqual(taken, [1]);
});
