/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** AIM D-404: the exact place of a record is the point of the surface that was clicked, and that click selects nothing. */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerAgentViewportHost, type AgentViewportHost } from '@/lib/agent-bridge/viewport-host';
import { useViewerStore } from '@/store';
import { wireSiteNotes } from './siteNoteBridge.js';
import { handleSiteNotePick, setSiteNotePost, useSiteNotePlace } from './siteNotePlace.js';

const HIDDEN_ROOM = new Set([7]);
let canvas: HTMLCanvasElement;
let unregister: () => void;
let hit: { expressId: number; point: { x: number; y: number; z: number } } | null;
let asked: Array<{ x: number; y: number; hiddenIds: unknown }>;
let sent: Array<Record<string, unknown>>;
let selected: string[];

const pointer = (type: string, at: number, id = 1) =>
  canvas.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: at, clientY: at }), { pointerId: id }));
const click = (from: number, to = from) => {
  pointer('pointerdown', from);
  pointer('pointerup', to);
  canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: to, clientY: to }));
};
const pick = (active = true) => handleSiteNotePick({ source: 'aim-bridge', type: 'SITE_NOTE_PICK', active });

describe('the exact place of a record in 3D', () => {
  beforeEach(() => {
    canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () => DOMRect.fromRect({ x: 10, y: 5, width: 800, height: 600 });
    document.body.appendChild(canvas);
    selected = [];
    asked = [];
    sent = [];
    hit = { expressId: 2, point: { x: 1.25, y: 0.4, z: -3 } };
    canvas.addEventListener('click', () => selected.push('click'));
    canvas.addEventListener('touchend', () => selected.push('touchend'));
    canvas.addEventListener('touchcancel', () => selected.push('touchcancel'));
    unregister = registerAgentViewportHost({
      canvas,
      renderer: {
        raycastScene: (x: number, y: number, options: { hiddenIds: unknown }) => {
          asked.push({ x, y, hiddenIds: options.hiddenIds });
          return hit && { intersection: hit };
        },
      },
      getPickOptions: () => ({ hiddenIds: HIDDEN_ROOM }),
    } as unknown as AgentViewportHost);
    useViewerStore.setState({
      models: new Map([['m', { id: 'm', ifcDataStore: { entities: { getGlobalId: (id: number) => `GUID-${id}` } } }]]) as never,
      resolveGlobalIdFromModels: ((id: number) => ({ modelId: 'm', expressId: id })) as never,
    });
    wireSiteNotes((message) => sent.push(message as unknown as Record<string, unknown>));
  });
  afterEach(() => {
    setSiteNotePost(null);
    unregister();
    canvas.remove();
    useViewerStore.setState({ models: new Map() });
  });

  it('sends the clicked point of the surface with its element, as visible in the scene', () => {
    pick();
    click(110);
    assert.deepEqual(asked, [{ x: 100, y: 105, hiddenIds: HIDDEN_ROOM }]);
    assert.deepEqual(sent, [{
      source: 'aim-bridge', type: 'SITE_NOTE_PLACE',
      guid: 'GUID-2', storeyGuid: null, world: { x: 1.25, y: 0.4, z: -3 }, yaw: null, plan: null,
    }]);
    assert.equal(useSiteNotePlace.getState().placing, false);
    assert.deepEqual(selected, [], 'the click that gave the point selected nothing');
    click(110);
    assert.deepEqual(selected, ['click'], 'the next one selects as before');
    assert.equal(sent.length, 1);
  });

  it('waits over a turn of the camera, a pinch and a click beside the model', () => {
    pick();
    click(100, 160);
    pointer('pointerdown', 100, 1);
    pointer('pointerdown', 200, 2);
    pointer('pointerup', 200, 2);
    pointer('pointerup', 100, 1);
    assert.equal(asked.length, 0);
    hit = null;
    click(100);
    assert.equal(asked.length, 1);
    assert.deepEqual(sent, []);
    assert.equal(useSiteNotePlace.getState().placing, true);
  });

  it('takes a tap of a finger too and ends the touch for the viewer', () => {
    pick();
    pointer('pointerdown', 110);
    pointer('pointerup', 110);
    canvas.dispatchEvent(new Event('touchend', { bubbles: true, cancelable: true }));
    assert.equal(sent.length, 1);
    assert.deepEqual(selected, ['touchcancel']);
  });

  it('Escape gives it up, and a host that ended it hears nothing', () => {
    pick();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    assert.deepEqual(sent, [{ source: 'aim-bridge', type: 'SITE_NOTE_PLACE_CANCEL' }]);
    pick();
    pick(false);
    click(110);
    assert.equal(sent.length, 1);
    assert.deepEqual(selected, ['click']);
  });
});
