/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The `SCANS_LOAD` message (AIM D-345). */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { parseScansLoad } from './aimScans.js';

const scan = { documentId: 'd', name: 'Room', url: 'https://aim.test/scan.laz', format: 'laz' };

it('keeps the scans it understands and leaves the others out', () => {
  const parsed = parseScansLoad({ canEdit: true, scans: [{ ...scan, sizeBytes: 5, place: '1NP', placement: { v: 1 } }, scan, { ...scan, format: 'pdf' }, { ...scan, url: '' }, null] });
  assert.deepEqual(parsed, {
    canEdit: true,
    scans: [{ ...scan, sizeBytes: 5, place: '1NP', placement: { v: 1 } }, { ...scan, sizeBytes: null, place: null, placement: null }],
  });
});

it('nobody may align unless the host says so, and a broken message is refused', () => {
  assert.equal(parseScansLoad({ scans: [], canEdit: 'yes' })?.canEdit, false);
  assert.equal(parseScansLoad({ scans: 'x' }), null);
});
