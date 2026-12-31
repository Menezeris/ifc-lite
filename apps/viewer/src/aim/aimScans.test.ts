/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The `SCANS_LOAD` message (AIM D-345). */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { describeScans, parseScansLoad, scanKey } from './aimScans.js';

const scan = { documentId: 'd', name: 'Room', url: 'https://aim.test/scan.laz', format: 'laz' };

it('keeps the scans it understands and leaves the others out', () => {
  const parsed = parseScansLoad({ canEdit: true, scans: [{ ...scan, sizeBytes: 5, place: '1NP', placement: { v: 1 } }, scan, { ...scan, format: 'pdf' }, { ...scan, url: '' }, null] });
  assert.deepEqual(parsed, {
    canEdit: true,
    scans: [{ ...scan, sizeBytes: 5, place: '1NP', placement: { v: 1 }, surface: null, surfaceProgress: null }, { ...scan, sizeBytes: null, place: null, placement: null, surface: null, surfaceProgress: null }],
  });
});

it('nobody may align unless the host says so, and a broken message is refused', () => {
  assert.equal(parseScansLoad({ scans: [], canEdit: 'yes' })?.canEdit, false);
  assert.equal(parseScansLoad({ scans: 'x' }), null);
});

const surface = { documentId: 's', name: 'Room', url: 'https://aim.test/scan.glb', sizeBytes: 9 };

it('a scan may have a surface, a GLB alone is a surface without points (D-479)', () => {
  const parsed = parseScansLoad({ scans: [{ ...scan, surface }, { ...scan, surface: { ...surface, url: 5 } }, { ...surface, format: 'glb' }] });
  assert.deepEqual(parsed?.scans.map((s) => s.surface), [{ ...surface, frame: null }, null, { ...surface, frame: null }]);
});

it('a surface made from the points says in which axes it lies, and a scan without one whether it is being made (D-482)', () => {
  const frame = { origin: [1, 2, 3], up: 'y' };
  const read = (extra: object) => parseScansLoad({ scans: [{ ...scan, ...extra }] })!.scans[0];
  assert.deepEqual(read({ surface: { ...surface, frame } }).surface?.frame, frame);
  assert.equal(read({ surface: { ...surface, frame: { origin: [1, 'x', 3] } } }).surface?.frame, null);
  assert.deepEqual(['making', 'failed', 'soon'].map((surfaceProgress) => read({ surfaceProgress }).surfaceProgress), ['making', 'failed', null]);
});

it('the chat reads what is shown and what a scan can be switched to (D-479)', () => {
  const { scans } = parseScansLoad({ scans: [{ ...scan, surface }, { ...scan, documentId: 'p' }, { ...surface, documentId: 'g', format: 'glb' }] })!;
  const state = { status: 'on', modelId: 'm' } as const;
  const read = (views: Record<string, 'points' | 'surface'>) => describeScans({ scans, views, states: { [scanKey('d', 'surface')]: state, p: state } }).map((s) => [s.status, s.view, s.views]);
  const others = [['on', 'points', ['points']], ['off', 'surface', ['surface']]];
  assert.deepEqual(read({}), [['on', 'surface', ['surface', 'points']], ...others]);
  assert.deepEqual(read({ d: 'points' }), [['off', 'points', ['surface', 'points']], ...others]);
});
