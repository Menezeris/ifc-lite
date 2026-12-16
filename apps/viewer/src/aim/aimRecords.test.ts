/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { describe, it } from 'node:test';
import assert from 'node:assert';

import { recordsCount, recordsPhotos, shownPins, thumbSrc } from './aimRecords.js';
import type { CaptureMediaWire } from './documentsQuery.js';

const item = (id: string, kind: string, extra: Partial<CaptureMediaWire> = {}): CaptureMediaWire => ({
  id,
  name: id,
  kind,
  kindLabel: kind === 'FOTO' ? 'Fotografia' : '360° panoráma',
  href: '/ifc?captures=s1',
  ...extra,
});

describe('shownPins (AIM D-278)', () => {
  const pins = [{ id: 'a' }, { id: 'b' }];
  it('all pins when the ribbon toggle is on', () => {
    assert.deepStrictEqual(shownPins(pins, true, null), pins);
  });
  it('off by default: only the selected pin, none without a selection', () => {
    assert.deepStrictEqual(shownPins(pins, false, 'b'), [{ id: 'b' }]);
    assert.deepStrictEqual(shownPins(pins, false, null), []);
  });
});

describe('recordsPhotos (AIM D-278)', () => {
  const media = [
    item('own', 'FOTO', { direct: true, captureId: 'c1' }),
    item('room1', 'PANO360'),
    item('room2', 'FOTO'),
    item('door', 'FOTO', { element: { id: 'e1', name: 'Dvere D12' }, via: 'pri prvku Dvere D12' }),
  ];
  it('splits own notes, notes of other elements and the room, keeping the host order', () => {
    const out = recordsPhotos(media);
    assert.deepStrictEqual(out.own.map((m) => m.id), ['own']);
    assert.deepStrictEqual(out.elements.map((m) => m.id), ['door']);
    assert.deepStrictEqual(out.room.map((m) => m.id), ['room1', 'room2']);
    assert.strictEqual(out.total, 4);
  });
  it('filters by kind but counts every kind', () => {
    const out = recordsPhotos(media, 'PANO360');
    assert.deepStrictEqual([...out.own, ...out.room].map((m) => m.id), ['room1']);
    assert.deepStrictEqual(out.kinds, [
      { code: 'FOTO', label: 'Fotografia', count: 3 },
      { code: 'PANO360', label: '360° panoráma', count: 1 },
    ]);
  });
  it('resolves host paths of thumbnails and drops other schemes', () => {
    const out = recordsPhotos(
      [item('a', 'FOTO', { thumbUrl: '/aim/thumb' }), item('b', 'FOTO', { thumbUrl: 'javascript:x' })],
      'all',
      'https://aim.example',
    );
    assert.strictEqual(out.room[0].thumbUrl, 'https://aim.example/aim/thumb');
    assert.ok(!('thumbUrl' in out.room[1]));
  });
});

describe('thumbSrc', () => {
  it('keeps absolute URLs, refuses protocol-relative paths and a bad origin', () => {
    assert.strictEqual(thumbSrc('https://x/t.jpg', null), 'https://x/t.jpg');
    assert.strictEqual(thumbSrc('//evil/t.jpg', 'https://aim.example'), undefined);
    assert.strictEqual(thumbSrc('/t.jpg', null), undefined);
    assert.strictEqual(thumbSrc('/t.jpg', 'https://aim.example/path'), undefined);
  });
});

describe('recordsCount', () => {
  it('photos plus the larger of the two document lists', () => {
    assert.strictEqual(recordsCount(2, 3, 1), 5);
    assert.strictEqual(recordsCount(0, 0, 4), 4);
  });
});
