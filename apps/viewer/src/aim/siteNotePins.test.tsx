/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The pin layer is drawn over the 3D view, so an error in it blanks the whole viewer (25 Dec: an icon used and not
 * imported). These tests draw every kind of pin, in 3D and on a plan page, and tap the plan for a place.
 */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { render, cleanup } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { AimPlanSiteNotePins } from './AimSiteNotePins.js';
import { CapturePinLayer } from './CapturePinLayer.js';
import { useCapturePinEdit } from './capturePinEdit.js';
import { useCapturePinsStore } from './capturePinsStore.js';
import { setSiteNotePost, useSiteNotePlace } from './siteNotePlace.js';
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
    useViewerStore.setState({ cameraCallbacks: { ...initialCamera, projectToScreen: () => ({ x: 10, y: 10 }) } });
  });
  afterEach(() => {
    cleanup();
    useCapturePinsStore.setState({ pins: [], visible: false, selectedId: null });
    setSiteNotePost(null);
    useViewerStore.setState({ cameraCallbacks: initialCamera, models: new Map() });
    useViewerStore.getState().setUnderlayDrawings([]);
  });

  it('draws every kind of pin over the 3D view', async () => {
    const container = render(<div><canvas /><CapturePinLayer /></div>);
    await frames();
    const ids = [...container.querySelectorAll('[data-capture-pin-id]')].map((pin) => pin.getAttribute('data-capture-pin-id'));
    assert.deepEqual(ids, ['photo', 'pano', 'note', 'private']);
  });

  it('says how many records have no place when the person switches the pins on, never by itself', async () => {
    const lostPin = { id: 'lost', kind: 'photo', note: true, anchorGuid: 'SCAN' } as CapturePinWire;
    const all = [...PINS, lostPin];
    useCapturePinsStore.setState({ pins: [], visible: false, sayLost: false });
    useViewerStore.setState({ models: new Map([['m', { id: 'm', visible: true }]]) as never });
    const container = render(<div><canvas /><CapturePinLayer /></div>);
    const notice = () => container.querySelector('[data-aim-lost-pins]');
    act(() => useCapturePinsStore.getState().load({ captures: all, records: [], show: true } as never));
    await frames();
    assert.equal(useCapturePinsStore.getState().visible, true);
    assert.equal(notice(), null, 'pins the host switched on say nothing');
    act(() => useCapturePinsStore.getState().setVisible(false));
    act(() => useCapturePinsStore.getState().setVisible(true));
    assert.equal(notice()?.getAttribute('data-aim-lost-pins'), '1');
    act(() => notice()?.querySelector('button')?.click());
    assert.equal(notice(), null);
    act(() => useCapturePinsStore.getState().setPins([...all, { ...lostPin, id: 'second' }]));
    assert.equal(notice(), null, 'closed stays closed when more records come');
    act(() => useCapturePinEdit.getState().start('lost'));
    await frames();
    assert.equal(notice()?.getAttribute('data-aim-lost-pins'), '2', 'the move the person asked for cannot begin');
    act(() => useCapturePinEdit.getState().stop());
    act(() => useCapturePinsStore.getState().setVisible(true));
    // The card of a running edit takes its spot.
    act(() => useCapturePinEdit.getState().start('note'));
    await frames();
    assert.ok(container.querySelector('[role="toolbar"]'));
    assert.equal(container.querySelectorAll('input[type="range"]').length, 0, 'a text note has nothing to turn');
    assert.equal(notice(), null);
    act(() => useCapturePinEdit.getState().stop());
  });

  it('begins the edit the host asked for although the pins are off', async () => {
    useCapturePinsStore.setState({ visible: false });
    const container = render(<div><canvas /><CapturePinLayer /></div>);
    act(() => useCapturePinEdit.getState().start('note'));
    await frames();
    assert.deepEqual(useCapturePinEdit.getState().draft?.world, world);
    assert.ok(container.querySelector('[data-capture-pin-id="note"]'));
    assert.equal(container.querySelector('[data-capture-pin-id="photo"]'), null);
    act(() => useCapturePinEdit.getState().stop());
  });

  it('puts the pin being moved where the scene is clicked, and a drag of the camera leaves it', async () => {
    const world = { x: 1, y: 1.5, z: 2 };
    useViewerStore.setState({ cameraCallbacks: { ...useViewerStore.getState().cameraCallbacks, unprojectToFloor: (x: number, y: number, floor: number) => ({ x, y: floor, z: y }) } });
    useCapturePinEdit.setState({ id: 'note', draft: null, box: null });
    const container = render(<><canvas /><CapturePinLayer /></>);
    await frames();
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    const selects: string[] = [];
    canvas.addEventListener('click', () => selects.push('element'));
    const press = (from: number, to: number) => act(async () => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: from, clientY: from }));
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: to, clientY: to }));
    });
    await press(10, 90);
    assert.deepEqual(useCapturePinEdit.getState().draft?.world, world);
    await press(40, 41);
    assert.deepEqual(useCapturePinEdit.getState().draft?.world, { x: 41, y: 1.5, z: 41 });
    assert.deepEqual(selects, ['element'], 'the click that moved the pin selected nothing');
    act(() => useCapturePinEdit.getState().stop());
    await press(50, 50);
    assert.equal(selects.length, 2);
  });

  it('off means off in 3D and on a plan, only an open record keeps its pin, until it closes (AIM D-448)', async () => {
    useCapturePinsStore.setState({ pins: PINS.map((pin) => ({ ...pin, plan: { documentId: 'a', page: 1, u: 0.5, v: 0.5 } }) as never) });
    useViewerStore.getState().setUnderlayDrawings([{ id: 'a', name: 'Plan', pdfUrl: 'a.pdf', placement: { storeyGuid: 'S1', page: 1, storeyZ: 0, pageSize: [100, 100], affine: [1, 0, 0, 0, 1, 0] } as never }]);
    const container = render(<div><canvas /><CapturePinLayer /><AimPlanSiteNotePins docId="a" page={1} /></div>);
    const shown = async () => {
      await frames();
      return [
        [...container.querySelectorAll('[data-capture-pin-id]')].map((n) => n.getAttribute('data-capture-pin-id')),
        [...container.querySelectorAll('[data-aim-plan-site-note]')].map((n) => n.getAttribute('data-aim-plan-site-note')),
      ];
    };
    act(() => useCapturePinsStore.getState().clickPin('pano'));
    act(() => useCapturePinsStore.getState().setVisible(false));
    assert.deepEqual(await shown(), [[], []]);
    act(() => useCapturePinsStore.getState().clickPin('pano'));
    assert.deepEqual(await shown(), [['pano'], ['pano']]);
    act(() => useCapturePinsStore.getState().selectPin(null)); // CAPTURE_OPEN {id: null}: the host closed it
    assert.deepEqual(await shown(), [[], []]);
  });

  it('draws every kind of pin on a plan page', () => {
    useCapturePinsStore.setState({ pins: PINS.map((pin) => ({ ...pin, plan: { documentId: 'a', page: 1, u: 0.5, v: 0.5 } }) as never) });
    useViewerStore.getState().setUnderlayDrawings([{ id: 'a', name: 'Plan', pdfUrl: 'a.pdf', placement: { storeyGuid: 'S1', page: 1, storeyZ: 0, pageSize: [100, 100], affine: [1, 0, 0, 0, 1, 0] } as never }]);
    const container = render(<AimPlanSiteNotePins docId="a" page={1} />);
    assert.equal(container.querySelectorAll('[data-aim-plan-site-note] svg').length, PINS.length);
  });

  it('takes the place from a tap on the plan', () => {
    const sent: Array<Record<string, unknown>> = [];
    setSiteNotePost((message) => sent.push(message as unknown as Record<string, unknown>));
    useViewerStore.getState().setUnderlayDrawings([{ id: 'a', name: 'Plan', pdfUrl: 'a.pdf', placement: { storeyGuid: 'S1', page: 1, storeyZ: 0, pageSize: [100, 100], affine: [1, 0, 0, 0, 1, 0] } as never }]);
    const container = render(<AimPlanSiteNotePins docId="a" page={1} />);
    assert.equal(container.querySelector('[data-aim-site-note-plan-target]'), null);
    act(() => useSiteNotePlace.setState({ placing: true }));
    const target = container.querySelector('[data-aim-site-note-plan-target]') as HTMLElement;
    target.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 100 });
    act(() => { target.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 50, clientY: 50 })); });
    assert.deepEqual(sent.map(({ type, storeyGuid, plan }) => ({ type, storeyGuid, plan })), [
      { type: 'SITE_NOTE_PLACE', storeyGuid: 'S1', plan: { documentId: 'a', page: 1, u: 0.25, v: 0.5 } },
    ]);
  });
});
