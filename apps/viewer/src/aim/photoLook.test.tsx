/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** The quick look at a photo in the viewer (AIM D-453): what a click opens, its buttons, and the way to other photos. */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { render, cleanup } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { AimPhotoBar } from './AimPhotoBar';
import { AimPhotoLook } from './AimPhotoLook';
import { AimPhotoLookOverView, AimPhotoLookWithoutView } from './AimPhotoLookSlot';
import { usePhotoSteps } from './AimPhotoSteps';
import { useCapturePinsStore } from './capturePinsStore.js';
import { handlePhotoCamera, setPhotoCameraPost, usePhotoCamera } from './photoCamera.js';
import { spherePainter } from './photoSphere.js';
import { handlePhotoLook, keptPose, setPhotoLookPost, startPose, usePhotoLook } from './photoLook.js';
import { readSiteRecords } from './siteRecordList.js';
import { closeTab, PHOTO_TAB_ID } from './viewTabsPlan.js';
import { photoLeft, syncPhoto } from './viewTabsPhoto.js';
import { useAimViewTabs } from './viewTabsStore.js';

const SHOW = { source: 'aim-bridge' as const };
const RECORDS = [
  { id: 'new', kind: 'photo', name: 'Kitchen', room: '1.10', place: 'k', takenAt: '2026-12-20T08:00:00Z', beside: true, world: { x: 1, y: 1.6, z: 2 }, yaw: 1, author: 'Jana', text: 'Loose handle', element: 'D1' },
  { id: 'old', kind: 'photo', name: 'Kitchen', room: '1.10', place: 'k', takenAt: '2026-11-28T08:00:00Z', beside: true },
  { id: 'hall', kind: 'pano360', room: '1.11', aligned: true, yaw: 0.5, world: { x: 5, y: 1.6, z: 2 }, takenAt: '2026-12-01T08:00:00Z' },
  { id: 'note', kind: 'note', room: '1.12' },
];
const pins = () => useCapturePinsStore.getState();
const press = (ui: Element, name: string) => { const b = ui.querySelector<HTMLButtonElement>(`[data-aim-photo-${name}]`); assert.ok(b, name); act(() => b.click()); };
const key = (k: string, more: KeyboardEventInit = {}) => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, cancelable: true, bubbles: true, ...more })); });
const Look = () => { const id = useCapturePinsStore((s) => s.lookId); return id ? <AimPhotoLook id={id} /> : null; };

describe('quick look at a photo (AIM D-453)', () => {
  let opened: unknown[][] = [];
  let asked: string[] = [];
  const said: { type: string }[] = [];
  beforeEach(() => {
    opened = [];
    asked = [];
    said.length = 0;
    setPhotoLookPost((m) => { asked.push(m.captureId); });
    setPhotoCameraPost((m) => { said.push(m); });
    pins().setEmitClick((...args) => { opened.push(args); });
    pins().load({ captures: [], records: RECORDS, look: true });
  });
  afterEach(() => {
    cleanup();
    pins().setEmitClick(null);
    pins().selectPin(null);
    pins().load({ captures: [] });
    setPhotoLookPost(null);
    setPhotoCameraPost(null);
    useViewerStore.setState({ isMobile: false });
    useCapturePinsStore.setState({ hasView: false });
  });

  it('opens a photo here and nothing in the host; a note opens there', () => {
    pins().clickPin('new');
    assert.deepEqual([pins().lookId, asked, opened], ['new', ['new'], []]);
    pins().closeLook();
    pins().clickPin('note');
    assert.deepEqual([pins().lookId, opened], [null, [['note']]]);
  });

  it('leaves the photo to a host that does not hand pictures over', () => {
    pins().load({ captures: [], records: RECORDS });
    pins().clickPin('new');
    assert.deepEqual([pins().lookId, opened], [null, [['new']]]);
  });

  it('keeps the pin of the record open in the host when the look closes', () => {
    pins().selectPin('hall');
    pins().clickPin('new');
    assert.equal(pins().selectedId, 'new');
    pins().closeLook();
    assert.equal(pins().selectedId, 'hall');
  });

  it('takes only the answer for the photo asked last', () => {
    pins().clickPin('old');
    pins().clickPin('new');
    assert.equal(handlePhotoLook({ ...SHOW, type: 'CAPTURE_LOOK_FILE', captureId: 'old', file: new Blob(['a']) }), true);
    assert.equal(usePhotoLook.getState().file, null);
    handlePhotoLook({ ...SHOW, type: 'CAPTURE_LOOK_FILE', captureId: 'new', file: null });
    assert.deepEqual(usePhotoLook.getState().file, { id: 'new', blob: null });
    pins().closeLook();
    handlePhotoLook({ ...SHOW, type: 'CAPTURE_LOOK_FILE', captureId: 'new', file: null });
    assert.equal(usePhotoLook.getState().file, null);
    assert.equal(handlePhotoLook({ ...SHOW, type: 'CAPTURES_LOAD' }), false);
  });

  it('has the name, the date, and the ways to the record and to the model', () => {
    pins().clickPin('new');
    render(<Look />);
    const ui = document.body; // jsdom measures no 3D view, so the photo takes the whole viewer
    assert.match(ui.textContent ?? '', /Kitchen, 1\.10/);
    assert.equal(ui.querySelector('[data-aim-photo-record]'), null, 'the bar has no way to the register');
    press(ui, 'name');
    const said = ui.querySelector('[data-aim-photo-details]')?.textContent ?? '';
    for (const word of ['Loose handle', 'Jana', '1.10', 'D1']) assert.ok(said.includes(word), word);
    key('Escape');
    assert.deepEqual([ui.querySelector('[data-aim-photo-details]'), pins().lookId], [null, 'new'], 'Esc closes the details first');
    press(ui, 'name');
    press(ui, 'record');
    assert.deepEqual([opened, pins().lookId], [[['new', 'record']], null]);
    act(() => pins().clickPin('new'));
    press(ui, 'compare');
    assert.deepEqual(opened[1], ['new', 'compare']);
    act(() => pins().clickPin('hall'));
    assert.equal(ui.querySelector('[data-aim-photo-compare]'), null, 'nobody can show it beside the model');
  });

  it('shows the photo also while no model is open, and only once when one is', async () => {
    const shown = () => document.body.querySelectorAll('[data-aim-photo-look]').length;
    const settle = () => act(async () => { await new Promise((done) => { setTimeout(done, 20); }); });
    useViewerStore.setState({ isMobile: true });
    pins().clickPin('hall');
    render(<AimPhotoLookWithoutView />);
    await settle();
    assert.equal(shown(), 1);
    cleanup();
    render(<><AimPhotoLookOverView /><AimPhotoLookWithoutView /></>);
    await settle();
    assert.deepEqual([shown(), pins().hasView], [1, true]);
    act(() => useViewerStore.setState({ isMobile: false }));
    assert.equal(shown(), 0, 'a wide viewer has the photo in a tab');
    cleanup();
    assert.equal(pins().hasView, false);
  });

  it('gives the graphics memory back only when the canvas has left the page', async () => {
    let lost = 0;
    const gl = new Proxy({}, {
      get: (_, name) => name === 'getExtension' ? () => ({ loseContext: () => { lost += 1; } })
        : name === 'getParameter' ? () => 8192 : () => ({}),
    });
    const canvas = document.createElement('canvas');
    canvas.getContext = (() => gl) as unknown as typeof canvas.getContext;
    const before = globalThis.createImageBitmap;
    globalThis.createImageBitmap = (async () => ({ width: 2, height: 1, close: () => {} })) as unknown as typeof before;
    try {
      document.body.append(canvas);
      const painter = await spherePainter(canvas, new Blob(['a']));
      painter?.dispose();
      assert.equal(lost, 0, 'the canvas is set up again, its only context must live');
      canvas.remove();
      painter?.dispose();
      assert.equal(lost, 1);
    } finally {
      globalThis.createImageBitmap = before;
    }
  });

  it('closes the photo with its tab, whoever closes it, and the tab with the photo (AIM D-455)', () => {
    const tabs = () => useAimViewTabs.getState();
    const hasTab = () => tabs().tabs.some((t) => t.id === PHOTO_TAB_ID);
    pins().clickPin('new');
    syncPhoto('Kitchen, 1.10');
    assert.deepEqual([hasTab(), tabs().activeId, pins().lookId], [true, PHOTO_TAB_ID, 'new']);
    useAimViewTabs.setState(closeTab({ tabs: tabs().tabs, activeId: tabs().activeId, besideId: tabs().besideId }, PHOTO_TAB_ID));
    assert.deepEqual([hasTab(), pins().lookId], [false, null]);
    pins().clickPin('hall');
    syncPhoto('1.11');
    photoLeft();
    assert.deepEqual([hasTab(), pins().lookId], [false, null]);
  });

  it('says that the photo cannot be read and asks again', () => {
    pins().clickPin('new');
    render(<Look />);
    const ui = document.body; // jsdom measures no 3D view, so the photo takes the whole viewer
    act(() => { handlePhotoLook({ ...SHOW, type: 'CAPTURE_LOOK_FILE', captureId: 'new', file: null }); });
    const again = ui.querySelector<HTMLButtonElement>('[role="alert"] button');
    act(() => again?.click());
    assert.deepEqual(asked, ['new', 'new']);
  });

  it('goes to other dates and places by the buttons and the keyboard, and Esc closes it', () => {
    pins().clickPin('new');
    render(<Look />);
    const ui = document.body; // jsdom measures no 3D view, so the photo takes the whole viewer
    press(ui, 'step="older"');
    assert.equal(pins().lookId, 'old');
    key('ArrowRight');
    assert.equal(pins().lookId, 'new');
    key('PageDown');
    assert.equal(pins().lookId, 'hall');
    key('PageDown');
    assert.equal(pins().lookId, 'new', 'after the last place comes the first one');
    key('Escape');
    assert.equal(pins().lookId, null);
    assert.deepEqual(opened, []);
  });

  it('changes on a phone between the photo and the model from the same place, without a word to the host', () => {
    useCapturePinsStore.setState({ hasView: true });
    const before = window.matchMedia;
    window.matchMedia = (() => ({ matches: true })) as never;
    useViewerStore.setState({ isMobile: true });
    pins().clickPin('new');
    render(<Look />);
    assert.equal(document.querySelector('[data-aim-photo-compare]'), null);
    press(document.body, 'switch');
    const { camera } = usePhotoCamera.getState();
    assert.deepEqual([camera?.local, camera?.world, camera?.yaw], [true, { x: 1, y: 1.6, z: 2 }, 1]);
    press(document.body, 'switch');
    assert.equal(usePhotoCamera.getState().camera, null);
    assert.deepEqual(said, []);
    window.matchMedia = before;
  });

  it('keeps the direction from one 360 photo to the next, where the model knows both', () => {
    const [aligned, loose] = readSiteRecords([{ id: 'a', kind: 'pano360', aligned: true, yaw: 1 }, { id: 'b', kind: 'pano360', yaw: 2 }]);
    const pose = { yaw: 0.3, pitch: 0.1, fov: 1 };
    assert.deepEqual(startPose(aligned, keptPose(aligned, pose)), pose);
    assert.equal(startPose(aligned, keptPose(loose, pose)).yaw, 1);
    assert.equal(startPose(loose, keptPose(aligned, pose)).yaw, 2);
  });

  it('has the same ways in the bar of a linked 360 photo', () => {
    const Bar = () => <AimPhotoBar steps={usePhotoSteps(usePhotoCamera((s) => s.camera?.photo), true)} onGo={(r) => pins().openRecord(r.id, 'step')} />;
    pins().load({ captures: [], look: true, records: [
      { id: 'a', kind: 'pano360', place: 'a', takenAt: '2026-12-20T08:00:00Z', world: { x: 0, y: 1, z: 0 } },
      { id: 'a0', kind: 'pano360', place: 'a', takenAt: '2026-11-20T08:00:00Z', world: { x: 0, y: 1, z: 0 } },
    ] });
    handlePhotoCamera({ ...SHOW, type: 'PHOTO_CAMERA', camera: { world: null, guid: null, yaw: 0, pitch: 0, fov: 1, photo: 'a' } });
    const ui = render(<Bar />);
    key('ArrowLeft');
    assert.deepEqual(opened, [], 'the arrows alone are not taken from the viewer');
    key('ArrowLeft', { shiftKey: true });
    assert.deepEqual(opened, [['a0', 'step']]);
    assert.equal(ui.querySelector('[data-aim-photo-dates]')?.getAttribute('data-aim-photo-dates'), '2');
  });
});
