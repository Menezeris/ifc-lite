/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-413: the layer Reality over a digitized drawing. The host is a fake that keeps a layer and answers PASSPORT_REQUEST; what is tested is what the
 * person draws and sees, what goes to the host, and that no mark is lost on the way.
 */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, render } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { aimForkRealityEn } from '@/i18n/catalogues/aim-fork-reality.en';
import { startFoldsSidebarPane } from '@/components/viewer/welcome/useEmptyStartFold';
import { AimRealityBar } from './AimRealityBar.js';
import { AimRealitySlot } from './AimRealitySlot.js';
import { handlePassportResult, useAimDigitize } from './aimDigitize.js';
import { SOURCE } from './bridge-core.js';
import { setIdsHostPost } from './idsHost.js';
import { EMPTY_REALITY, useReality, type RealityLayer, type RealityMark } from './realityLayerStore.js';

const DOC = '0198a000-0000-7000-8000-0000000000d1';
const OTHER = '0198a000-0000-7000-8000-0000000000d2';
const PKG = '0198a000-0000-7000-8000-0000000000a1';
const text = (key: string) => (aimForkRealityEn as Record<string, string>)[`aimFork.reality.${key}`]!;

type Request = { id: string; action: string; payload: Record<string, unknown> };
let sent: Request[];
let layer: RealityLayer | null;
let refuse: string | null;
let ids: number;

const mark = (over: Partial<RealityMark> = {}): RealityMark => ({
  id: 'm1', n: 1, document_id: DOC, name: '1NP', page: 1, kind: 'cross', points: [{ x: 10, y: 10 }, { x: 20, y: 20 }], text: 'No stairs here', size_mm: null, ...over,
});

function answer({ action, payload }: Request): unknown {
  if (action === 'reality') return { layer };
  if (!layer) return {};
  if (action === 'reality_save') {
    const { id, ...m } = payload.mark as Partial<RealityMark>;
    if (id) layer = { ...layer, marks: layer.marks.map((x) => (x.id === id ? { ...x, ...m } : x)) };
    else layer = { ...layer, marks: [...layer.marks, mark({ ...m, id: `new${++ids}`, n: layer.marks.filter((x) => x.document_id === DOC).length + 1 })] };
  }
  if (action === 'reality_remove') layer = { ...layer, marks: layer.marks.filter((x) => x.id !== payload.id) };
  if (action === 'reality_text') layer = { ...layer, text: payload.text as string };
  return action === 'reality_use' ? { opened: true } : {};
}

const settle = () => act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const of = (action: string) => sent.filter((r) => r.action === action).map((r) => r.payload);
const click = async (el: Element | null | undefined) => {
  assert.ok(el, 'the control is there');
  act(() => (el as HTMLElement).click());
  await settle();
};
const type = (el: Element | null, value: string) => act(() => {
  assert.ok(el, 'the field is there');
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const submit = async (ui: ParentNode) => {
  act(() => { ui.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await settle();
};

function pointer(kind: string, target: EventTarget, x: number, y: number, id = 1): Event {
  const e = new MouseEvent(kind, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
  Object.defineProperty(e, 'pointerId', { value: id });
  target.dispatchEvent(e);
  return e;
}

/** The pane of a document: the bar in its strip, a page of 1000 x 500 px under it, the right column beside. */
function Pane({ docId = DOC }: { docId?: string }) {
  return (
    <div>
      <div data-pane>
        <div><AimRealityBar key={docId} docId={docId} /></div>
        <div data-page="1" ref={(el) => { if (el) el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1000, bottom: 500, x: 0, y: 0, width: 1000, height: 500, toJSON: () => ({}) }); }}>
          <div data-page="1" data-aim-digitize-layer />
        </div>
      </div>
      <aside><AimRealitySlot><p data-properties>props</p></AimRealitySlot></aside>
    </div>
  );
}

describe('the layer Reality in the viewer (AIM D-413)', () => {
  const page = (ui: ParentNode) => ui.querySelector('[data-page]')!;
  const drag = async (ui: ParentNode, ...path: Array<[number, number]>) => {
    act(() => {
      pointer('pointerdown', page(ui), ...path[0]!);
      for (const p of path.slice(1)) pointer('pointermove', window, ...p);
      pointer('pointerup', window, ...path.at(-1)!);
    });
    await settle();
  };
  const tool = (ui: ParentNode, id: string) => click(ui.querySelector(`[data-aim-reality-tool="${id}"]`));
  const items = (ui: ParentNode) => [...ui.querySelectorAll('[data-aim-reality-item]')];
  const open = async (docId = DOC) => {
    const ui = render(<Pane docId={docId} />);
    await settle();
    return ui;
  };
  const on = async () => {
    const ui = await open();
    await click(ui.querySelector('[data-aim-reality-on]'));
    return ui;
  };

  beforeEach(() => {
    sent = [];
    layer = { package_id: PKG, text: '', marks: [mark()], can_edit: true };
    refuse = null;
    ids = 0;
    useReality.setState(EMPTY_REALITY, true);
    useAimDigitize.setState({ sheets: { [DOC]: { kind: 'sheet', name: '1NP', calibrated: [] } as never, [OTHER]: { kind: 'sheet', name: 'A', calibrated: [] } as never, plain: { kind: 'none' } } });
    useViewerStore.setState({ selectedEntity: null, sidebarActivePanel: 'properties', startFoldLifted: { left: false, right: false } });
    setIdsHostPost((msg: Record<string, unknown>) => {
      const r = msg as unknown as Request;
      sent.push(r);
      const failed = refuse !== null && r.action !== 'reality';
      const data = failed ? null : answer(r);
      queueMicrotask(() => handlePassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: r.id, ...(failed ? { ok: false, error: refuse } : { ok: true, data }) }));
    });
  });
  afterEach(() => {
    cleanup();
    setIdsHostPost(null);
    useReality.setState(EMPTY_REALITY, true);
    useAimDigitize.setState({ sheets: {} });
  });

  it('is there only on a drawing of a package, and to a reader only when something is marked', async () => {
    const plain = await open('plain');
    assert.equal(plain.querySelector('[data-aim-reality-switch]'), null);
    assert.equal(sent.length, 0, 'another document asks the host nothing');
    cleanup();
    const ui = await open();
    assert.equal(ui.querySelector('[data-aim-reality-on]')!.textContent, text('layerCount').replace('{count}', '1'));
    assert.ok(ui.querySelector('[data-properties]'), 'the layer is off when a drawing opens');
    assert.equal(ui.querySelector('[data-aim-reality-mark]'), null);
    cleanup();
    useReality.setState(EMPTY_REALITY, true);
    layer = { package_id: PKG, text: '', marks: [], can_edit: false };
    assert.equal((await open()).querySelector('[data-aim-reality-switch]'), null);
  });

  it('a reader sees the marks and changes nothing', async () => {
    layer = { ...layer!, can_edit: false, text: 'All partitions are plasterboard.' };
    const ui = await on();
    assert.equal(items(ui).length, 1);
    assert.ok(ui.querySelector('[data-aim-reality-mark="m1"]'));
    assert.match(ui.textContent!, /All partitions are plasterboard/);
    for (const part of ['tools', 'words', 'edit', 'remove', 'use']) assert.equal(ui.querySelector(`[data-aim-reality-${part}]`), null, part);
  });

  it('crosses out with a drag, takes the words and gives them to the host once', async () => {
    const ui = await on();
    await tool(ui, 'cross');
    await drag(ui, [600, 300], [500, 100]);
    assert.equal(of('reality_save').length, 0, 'nothing is saved before the words');
    type(ui.querySelector('[data-aim-reality-text]'), ' No chimney ');
    await submit(ui);
    assert.deepEqual(of('reality_save'), [{ document_id: DOC, mark: { page: 1, kind: 'cross', points: [{ x: 50, y: 20 }, { x: 60, y: 60 }], text: 'No chimney', size_mm: null } }]);
    assert.deepEqual(items(ui).map((li) => li.getAttribute('data-aim-reality-item')), ['1', '2']);
    assert.ok(ui.querySelector('[data-aim-reality-mark="new1"]'));
    assert.equal(ui.querySelector('form'), null);
    assert.equal(ui.querySelectorAll('[data-aim-reality-layer]').length, 1, 'one layer for a page, though a layer over it has its number too');
  });

  it('the next stroke saves the mark before it, but never one that still says nothing', async () => {
    const ui = await on();
    await tool(ui, 'line');
    await drag(ui, [100, 100], [300, 100]);
    await drag(ui, [100, 200], [300, 200]);
    assert.equal(of('reality_save').length, 1);
    await tool(ui, 'arrow'); // saves the second line
    assert.equal(of('reality_save').length, 2);
    await drag(ui, [500, 300], [400, 300]);
    await drag(ui, [600, 300], [700, 300]);
    assert.equal(of('reality_save').length, 2);
    assert.match(ui.querySelector('[role="alert"]')!.textContent!, new RegExp(text('needText')));
    assert.deepEqual(useReality.getState().draft?.points, [{ x: 50, y: 60 }, { x: 40, y: 60 }], 'the arrow without words stays');
    await click(ui.querySelector('[data-aim-reality-close]'));
    assert.ok(useReality.getState().on, 'and the layer does not close over it');
    type(ui.querySelector('[data-aim-reality-text]'), 'Walled up');
    await click(ui.querySelector('[data-aim-reality-close]'));
    assert.equal(of('reality_save').length, 3);
    assert.ok(ui.querySelector('[data-properties]'));
  });

  it('a dimension needs its size in whole millimetres', async () => {
    const ui = await on();
    await tool(ui, 'dim');
    await drag(ui, [100, 100], [300, 104]);
    await submit(ui);
    assert.equal(of('reality_save').length, 0);
    assert.equal(ui.querySelector('[data-aim-reality-size]')!.getAttribute('aria-invalid'), 'true');
    type(ui.querySelector('[data-aim-reality-size]'), '2 100');
    await submit(ui);
    const { mark: m } = of('reality_save')[0] as { mark: RealityMark };
    assert.deepEqual([m.kind, m.size_mm, m.points[1]], ['dim', 2100, { x: 30, y: 20 }]);
    assert.match(items(ui)[1]!.textContent!, /2,100 mm/);
  });

  it('a refused save keeps the mark with its words and says why', async () => {
    const ui = await on();
    await tool(ui, 'free');
    await drag(ui, [100, 100], [200, 100], [200, 200], [100, 200], [101, 102]);
    type(ui.querySelector('[data-aim-reality-text]'), 'Fireplace');
    refuse = 'The drawing is locked.';
    await submit(ui);
    assert.equal(ui.querySelector('[role="alert"]')!.textContent, refuse);
    assert.equal((ui.querySelector('[data-aim-reality-text]') as HTMLInputElement).value, 'Fireplace');
    assert.equal(items(ui).length, 1);
    refuse = null;
    await submit(ui);
    assert.equal(items(ui).length, 2);
    assert.equal(ui.querySelector('polyline')!.getAttribute('fill-opacity'), '0.14', 'a closed shape is filled');
  });

  it('a stroke does not move the page or open a label under it, and without a tool the drawing works', async () => {
    const ui = await on();
    let reached = 0;
    page(ui).addEventListener('pointerdown', () => { reached += 1; });
    act(() => { pointer('pointerdown', page(ui), 300, 300); });
    assert.equal(reached, 1);
    const layerEl = ui.querySelector<HTMLElement>('[data-aim-reality-layer]')!;
    assert.deepEqual([layerEl.style.pointerEvents, layerEl.style.zIndex], ['none', '20']);
    await tool(ui, 'line');
    act(() => {
      pointer('pointerdown', page(ui), 300, 300);
      pointer('pointerdown', page(ui), 700, 300, 2); // a second finger
      pointer('pointermove', window, 800, 300, 2);
      pointer('pointermove', window, 500, 300);
      pointer('pointerup', window, 500, 300);
    });
    assert.equal(reached, 1);
    assert.equal(layerEl.style.pointerEvents, 'auto');
    assert.deepEqual(useReality.getState().draft?.points, [{ x: 30, y: 60 }, { x: 50, y: 60 }]);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.equal(useReality.getState().draft, null);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.equal(useReality.getState().tool, null);
    assert.equal(of('reality_save').length, 0);
  });

  it('changes and removes a mark, also one picked by its number on the drawing', async () => {
    const ui = await on();
    act(() => { pointer('pointerdown', ui.querySelector('[data-aim-reality-number] circle')!, 90, 50); });
    await settle();
    assert.equal(useReality.getState().selected, 'm1');
    await click(ui.querySelector('[data-aim-reality-edit]'));
    type(ui.querySelector('[data-aim-reality-text]'), 'Stairs are outside');
    await submit(ui);
    assert.deepEqual(of('reality_save')[0], { document_id: DOC, mark: { id: 'm1', page: 1, kind: 'cross', points: mark().points, text: 'Stairs are outside', size_mm: null } });
    await click(ui.querySelector('[data-aim-reality-remove]'));
    assert.deepEqual(of('reality_remove'), [{ document_id: DOC, id: 'm1' }]);
    assert.equal(items(ui).length, 0);
  });

  it('keeps the text for the whole building and gives the package to the digitization', async () => {
    layer = { ...layer!, marks: [mark(), mark({ id: 'x', document_id: OTHER, name: 'Section A' })] };
    const ui = await on();
    assert.match(ui.querySelector('[data-aim-reality-others]')!.textContent!, /Section A \(1\)/);
    type(ui.querySelector('[data-aim-reality-words]'), 'Partitions are plasterboard.');
    await click(ui.querySelector('[data-aim-reality-use]'));
    assert.deepEqual(of('reality_text'), [{ package_id: PKG, text: 'Partitions are plasterboard.' }]);
    assert.deepEqual(of('reality_use'), [{ package_id: PKG }]);
    assert.deepEqual(sent.map((r) => r.action).filter((a) => a.startsWith('check_start')), [], 'nothing paid starts from here');
  });

  it('an element clicked meanwhile shows its properties with the way back, and nothing stays after the drawing closes', async () => {
    const ui = await on();
    act(() => useViewerStore.setState({ selectedEntity: { modelId: 'm', expressId: 1 } }));
    assert.ok(ui.querySelector('[data-properties]'));
    await click(ui.querySelector('[data-aim-reality-back]'));
    assert.equal(ui.querySelector('[data-properties]'), null);
    cleanup();
    assert.equal(useReality.getState().docId, null);
    const slot = render(<AimRealitySlot><p data-properties>props</p></AimRealitySlot>);
    assert.ok(slot.querySelector('[data-properties]'));
  });

  it('opens the right column also without a model, and folds it again after', async () => {
    assert.ok(startFoldsSidebarPane(useViewerStore.getState()), 'without a model the column is folded');
    const ui = await on();
    assert.equal(startFoldsSidebarPane(useViewerStore.getState()), false);
    await click(ui.querySelector('[data-aim-reality-close]'));
    assert.ok(startFoldsSidebarPane(useViewerStore.getState()));
  });

  it('a host without the layer opens the drawing as before', async () => {
    setIdsHostPost((msg: Record<string, unknown>) => {
      const r = msg as unknown as Request;
      queueMicrotask(() => handlePassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: r.id, ok: false, error: 'unknown action' }));
    });
    assert.equal((await open()).querySelector('[data-aim-reality-switch]'), null);
  });
});
