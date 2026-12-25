/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The pin layer is drawn over the 3D view, so an error in it blanks the whole viewer (25 Dec: an icon used and not
 * imported). These tests draw every kind of pin and the banner of the place mode, in 3D and on a plan page.
 */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { render, cleanup } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { AimPlanSiteNotePins, AimSiteNotePlacingBanner } from './AimSiteNotePins.js';
import { CapturePinLayer } from './CapturePinLayer.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { useSiteNotePlace } from './siteNotePlace.js';
import type { CapturePinWire } from './bridge-protocol.js';

const world = { x: 1, y: 1.5, z: 2 };
const PINS = [
  { id: 'photo', kind: 'photo', world, yaw: 0 },
  { id: 'pano', kind: 'pano360', world },
  { id: 'note', kind: 'photo', note: true, world },
  { id: 'private', kind: 'photo', personal: true, world },
] as CapturePinWire[];

const initialCamera = useViewerStore.getState().cameraCallbacks;

/** Two frames of the projection loop. */
const frames = () => act(() => new Promise<void>((done) => { setTimeout(done, 80); }));

describe('site note pins (D-362)', () => {
  beforeEach(() => {
    useCapturePinsStore.setState({ pins: PINS, visible: true, selectedId: null });
    useSiteNotePlace.setState({ available: true, placing: false });
    useViewerStore.setState({ cameraCallbacks: { ...initialCamera, projectToScreen: () => ({ x: 10, y: 10 }) } });
  });
  afterEach(() => {
    cleanup();
    useCapturePinsStore.setState({ pins: [], visible: false, selectedId: null });
    useSiteNotePlace.setState({ available: false, placing: false });
    useViewerStore.setState({ cameraCallbacks: initialCamera });
    useViewerStore.getState().setUnderlayDrawings([]);
  });

  it('draws the banner of the place mode and Escape ends it', () => {
    const container = render(<AimSiteNotePlacingBanner />);
    act(() => useSiteNotePlace.getState().start());
    assert.equal(container.querySelectorAll('[data-aim-site-note-placing] svg').length, 2);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    assert.equal(container.querySelector('[data-aim-site-note-placing]'), null);
  });

  it('draws every kind of pin over the 3D view, with the banner', async () => {
    const container = render(<div><canvas /><CapturePinLayer /></div>);
    act(() => useSiteNotePlace.getState().start());
    await frames();
    const ids = [...container.querySelectorAll('[data-capture-pin-id]')].map((pin) => pin.getAttribute('data-capture-pin-id'));
    assert.deepEqual(ids, ['photo', 'pano', 'note', 'private']);
    assert.ok(container.querySelector('[data-aim-site-note-placing]'));
  });

  it('draws every kind of pin on a plan page', () => {
    useCapturePinsStore.setState({ pins: PINS.map((pin) => ({ ...pin, plan: { documentId: 'a', page: 1, u: 0.5, v: 0.5 } }) as never) });
    useViewerStore.getState().setUnderlayDrawings([{ id: 'a', name: 'Plan', pdfUrl: 'a.pdf', placement: { storeyGuid: 'S1', page: 1, storeyZ: 0, pageSize: [100, 100], affine: [1, 0, 0, 0, 1, 0] } as never }]);
    const container = render(<AimPlanSiteNotePins docId="a" page={1} />);
    assert.equal(container.querySelectorAll('[data-aim-plan-site-note] svg').length, PINS.length);
  });
});
