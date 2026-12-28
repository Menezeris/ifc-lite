/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Klik na popisok výkresu (AIM D-130, D-412): prvok v scéne sa vyberie, prvok mimo nej si viewer vypýta od hosta,
 * lebo výkres sa otvára aj bez modelu (D-261).
 */

import '@/test/setup-dom.js';
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act, useRef } from 'react';
import { render, cleanup } from '@/test/render.js';
import { useAimPanelStore } from './aimPanelStore.js';
import { canStartPan } from './docPan.js';
import { listenDocLinks, useAimDocLinks, useAimDocLinksStore } from './docLinks.js';

const door = { guid: '0DoorGuid000000000001a', ref: 'DD01.08.0001' };
const zone = { guid: '0ZoneGuid000000000001a', ref: 'Z1', members: ['0RoomGuid000000000001a', '0RoomGuid000000000002a'] };
const at = { x: 0.1, y: 0.2, w: 0.01, h: 0.01, label: 'L' };

function Page() {
  const pages = useRef(new Map<number, HTMLDivElement>());
  useAimDocLinks('doc', pages);
  return <div ref={(el) => { if (el) pages.current.set(1, el); }} />;
}

/** The boxes of the page, with what was selected and what the host was asked for. */
function mount(targets: unknown[], loaded: string[]) {
  const selected: string[] = [];
  const asked: string[][] = [];
  listenDocLinks((guid) => loaded.includes(guid) && selected.push(guid) > 0, (guids) => asked.push(guids));
  const send = () => act(() => useAimDocLinksStore.getState().setDocuments([{ documentId: 'doc', page: 1, links: [{ ...at, targets }] }]));
  const ui = render(<Page />);
  send();
  const box = () => ui.querySelector<HTMLElement>('[data-aim-links] > [role="button"]');
  return { ui, selected, asked, send, click: () => box()?.click(), flagged: () => box()?.hasAttribute('data-aim-link-missing') };
}

describe('click on a label of a drawing (AIM D-412)', () => {
  afterEach(cleanup);

  it('selects an element of the scene and does not ask the host', () => {
    const m = mount([door], [door.guid]);
    m.click();
    assert.deepEqual(m.selected, [door.guid]);
    assert.deepEqual(m.asked, []);
    assert.equal(m.flagged(), false);
  });

  it('asks the host for an element whose model is not in the scene; new links of the host clear the flag', () => {
    const m = mount([door], []);
    m.click();
    assert.deepEqual(m.asked, [[door.guid]]);
    assert.equal(m.flagged(), true);
    m.send();
    assert.equal(m.flagged(), false);
  });

  it('asks for a zone with one of its rooms, because a zone may have no geometry', () => {
    const m = mount([zone], []);
    m.click();
    assert.deepEqual(m.asked, [[zone.guid, zone.members[0]]]);
  });

  it('asks for the candidate picked from the list', () => {
    const other = { guid: '0DoorGuid000000000002a', ref: 'DD01.08.0002' };
    const m = mount([door, other], []);
    m.click();
    assert.deepEqual(m.asked, []);
    m.ui.querySelectorAll<HTMLButtonElement>('[data-aim-link-picker] button')[1]?.click();
    assert.deepEqual(m.asked, [[other.guid]]);
  });

  it('marks the label of the selected element, also through a room of its zone, and clears it with the selection', () => {
    const m = mount([zone], []);
    const marked = () => m.ui.querySelectorAll('[data-aim-link-selected]').length;
    act(() => useAimPanelStore.getState().beginLoading(door.guid));
    assert.equal(marked(), 0);
    act(() => useAimPanelStore.getState().beginLoading(zone.members[1]));
    assert.equal(marked(), 1);
    m.send();
    assert.equal(marked(), 1);
    act(() => useAimPanelStore.getState().clear());
    assert.equal(marked(), 0);
  });

  it('opens an element by its place from the model, which lies under the labels and lets the drawing be dragged', () => {
    const wall = { guid: '0WallGuid000000000001a', ref: 'Stena' };
    const m = mount([door], [wall.guid, door.guid]);
    const area = [[0.2, 0.2], [0.6, 0.2], [0.6, 0.4]];
    act(() =>
      useAimDocLinksStore.getState().setDocuments([
        { documentId: 'doc', page: 1, links: [{ ...at, targets: [door] }, { x: 0.2, y: 0.2, w: 0.4, h: 0.2, label: 'Stena', targets: [wall], area }] },
      ]),
    );
    const place = m.ui.querySelector<HTMLElement>('[data-aim-link-area]')!;
    assert.equal(place.title, 'Stena');
    assert.match(place.style.clipPath, /polygon\(0% 0%, ?100% 0%, ?100% 100%\)/);
    // over the text of the page (1), under its frames (3), BCF topics (4) and labels (10)
    assert.deepEqual([place, m.ui.querySelector<HTMLElement>('[role="button"]')!].map((e) => e.parentElement?.style.zIndex), ['2', '10']);
    assert.equal(canStartPan({ button: 0, pointerType: 'mouse', target: place }), true);
    let down = 0;
    m.ui.addEventListener('pointerdown', () => down++);
    const press = (init: MouseEventInit = {}) => place.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10, ...init }));
    const release = (x = 10) => place.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: 10 }));
    // a drag and a press another mode has taken (here Alt, which corrects links) open nothing
    press(), release(40), press({ altKey: true }), release(), release();
    assert.deepEqual([down, m.selected], [1, []]);
    press(), release();
    assert.deepEqual(m.selected, [wall.guid]);
    act(() => useAimPanelStore.getState().beginLoading(wall.guid));
    assert.equal(place.hasAttribute('data-aim-link-selected'), true);
    act(() => useAimPanelStore.getState().clear());
    m.send();
    assert.equal(m.ui.querySelectorAll('[data-aim-link-areas]').length, 0);
  });
});
