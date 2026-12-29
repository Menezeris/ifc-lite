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
import { handlePassportResult } from './aimDigitize.js';
import { useAimPanelStore } from './aimPanelStore.js';
import { useAimDocLinksStore, pageKey, type DocLink } from './docLinks.js';
import { hostReply } from './hostReplies.js';
import { SOURCE } from './bridge-core.js';
import { setIdsHostPost } from './idsHost.js';
import { EMPTY_REALITY, useReality, type ChangeOffer, type RealityLayer, type RealityMark, type SpokenMark } from './realityLayerStore.js';

const DOC = '0198a000-0000-7000-8000-0000000000d1';
const OTHER = '0198a000-0000-7000-8000-0000000000d2';
const PKG = '0198a000-0000-7000-8000-0000000000a1';
const text = (key: string) => (aimForkRealityEn as Record<string, string>)[`aimFork.reality.${key}`]!;

type Request = { id: string; action: string; payload: Record<string, unknown> };
let sent: Request[];
let told: unknown[];
let layer: RealityLayer | null;
let refuse: string | null;
let ids: number;
let dictation: unknown;
let change: ChangeOffer | undefined;
let said: SpokenMark | null;

const mark = (over: Partial<RealityMark> = {}): RealityMark => ({
  id: 'm1', n: 1, document_id: DOC, name: '1NP', page: 1, kind: 'cross', points: [{ x: 10, y: 10 }, { x: 20, y: 20 }], text: 'No stairs here', size_mm: null, ...over,
});

function answer({ action, payload }: Request): unknown {
  if (action === 'reality') return { layer, dictation, ...(change ? { change } : {}) };
  if (action === 'dictation_start') return { language: payload.language };
  if (action === 'dictation_stop') return { said: payload.discard ? null : said };
  if (!layer) return {};
  if (action === 'change_create') {
    const gone = new Set((payload.marks as RealityMark[]).map((m) => m.id));
    layer = { ...layer, marks: layer.marks.filter((m) => !gone.has(m.id)) };
    return { id: 't1', ref: '#12', into: !!change?.into };
  }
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
  const voice = (ui: ParentNode) => click(ui.querySelector('[data-aim-reality-voice]'));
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
    told = [];
    layer = { package_id: PKG, text: '', marks: [mark()], can_edit: true };
    refuse = null;
    ids = 0;
    dictation = { language: 'sk' };
    said = null;
    useAimDocLinksStore.setState({ pages: new Map() });
    useReality.setState(EMPTY_REALITY, true);
    useAimPanelStore.setState({ embedded: true });
    change = undefined;
    useViewerStore.setState({ selectedEntity: null, sidebarActivePanel: 'properties', startFoldLifted: { left: false, right: false } });
    setIdsHostPost((msg: Record<string, unknown>) => {
      const r = msg as unknown as Request;
      if (msg.type === 'REALITY_VOICE') return void told.push(msg.state);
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
    useAimPanelStore.setState({ embedded: false });
  });

  it('is there only in the platform, and to a reader only when something is marked', async () => {
    useAimPanelStore.setState({ embedded: false });
    const plain = await open();
    assert.equal(plain.querySelector('[data-aim-reality-switch]'), null);
    assert.equal(sent.length, 0, 'the viewer alone asks nobody');
    cleanup();
    useAimPanelStore.setState({ embedded: true });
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

  const spoken = (over: Partial<SpokenMark>): SpokenMark => ({ kind: 'arrow', size_mm: null, text: '', rest: '', ...over });
  const hear = async (words: string, error?: string) => {
    act(() => { assert.ok(hostReply({ source: SOURCE, type: 'DICTATION_TEXT', text: words, ...(error ? { error } : {}) })); });
    await settle();
  };
  const mic = (ui: ParentNode, into: string, what: string) => ui.querySelector<HTMLElement>(`[data-aim-reality-dictate="${into}"] [data-aim-reality-${what}]`);
  const value = (ui: ParentNode, field: string) => ui.querySelector<HTMLInputElement>(`[data-aim-reality-${field}]`)?.value;
  const select = (el: Element | null, v: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, v);
    el!.dispatchEvent(new Event('change', { bubbles: true }));
  });

  it('has no microphone when the host cannot listen', async () => {
    dictation = undefined;
    const ui = await on();
    await tool(ui, 'line');
    await drag(ui, [100, 100], [300, 100]);
    assert.ok(ui.querySelector('[data-aim-reality-writing]'));
    assert.equal(ui.querySelector('[data-aim-reality-dictate]'), null);
    assert.equal(ui.querySelector('[data-aim-reality-voice]'), null);
    assert.equal(told.length, 0);
  });

  it('dictates into a mark: the words while they come, the size into its own field, and back', async () => {
    const ui = await on();
    await tool(ui, 'line');
    await drag(ui, [100, 100], [300, 100]);
    type(ui.querySelector('[data-aim-reality-text]'), 'new');
    await click(mic(ui, 'draft', 'mic'));
    assert.deepEqual(of('dictation_start'), [{ language: 'sk' }]);
    assert.ok(ui.textContent!.includes(text('listeningMark')));
    await hear('partition 100');
    assert.equal(value(ui, 'text'), 'new partition 100');
    said = spoken({ kind: 'line', size_mm: 100, text: 'partition 100 mm', rest: 'partition' });
    await click(mic(ui, 'draft', 'done'));
    assert.deepEqual([value(ui, 'text'), value(ui, 'size')], ['new partition', '100']);
    assert.equal(of('reality_save').length, 0, 'the person sees it before it is saved');
    await click(mic(ui, 'draft', 'undo'));
    assert.deepEqual([value(ui, 'text'), value(ui, 'size'), mic(ui, 'draft', 'undo')], ['new', '', null]);
    assert.equal(ui.querySelector('[data-aim-reality-kind]'), null, 'a mark drawn with its tool keeps its kind');
  });

  it('a place pointed at gets its kind from the sentence, and the person may change it before saving', async () => {
    const ui = await on();
    await voice(ui);
    await drag(ui, [100, 100], [300, 102]);
    assert.equal(of('dictation_start').length, 1, 'it listens at once');
    said = spoken({ kind: 'line', size_mm: 100, text: 'priečka, 100 mm', rest: 'priečka' });
    await click(mic(ui, 'draft', 'done'));
    assert.deepEqual([value(ui, 'kind'), value(ui, 'text'), value(ui, 'size')], ['line', 'priečka', '100']);
    select(ui.querySelector('[data-aim-reality-kind]'), 'arrow');
    assert.deepEqual([value(ui, 'text'), value(ui, 'size')], ['priečka, 100 mm', undefined]);
    select(ui.querySelector('[data-aim-reality-kind]'), 'line');
    await submit(ui);
    assert.deepEqual(of('reality_save'), [{ document_id: DOC, mark: { page: 1, kind: 'line', points: [{ x: 10, y: 20 }, { x: 30, y: 20 }], text: 'priečka', size_mm: 100 } }]);
  });

  it('a tap crosses out the element there, but not a whole room; otherwise it is an arrow', async () => {
    const link = (label: string, x: number, y: number, w: number, h: number) => ({ x, y, w, h, label, area: [[x, y], [x + w, y], [x + w, y + h]] }) as unknown as DocLink;
    useAimDocLinksStore.setState({ pages: new Map([[pageKey(DOC, 1), [link('1.01', 0.1, 0.1, 0.5, 0.5), link('SN01', 0.2, 0.2, 0.2, 0.02)]]]) });
    said = spoken({ kind: 'cross', text: 'táto priečka tu nie je', rest: 'táto priečka tu nie je' });
    const ui = await on();
    await voice(ui);
    await drag(ui, [300, 105], [300, 105]);
    assert.equal(value(ui, 'text'), '');
    await submit(ui);
    assert.deepEqual((of('reality_save')[0]!.mark as RealityMark).points, [{ x: 20, y: 20 }, { x: 40, y: 22 }], 'saving takes the sentence that is still being said');
    await drag(ui, [500, 250], [500, 250]);
    await click(mic(ui, 'draft', 'done'));
    await submit(ui);
    const { kind, text: words } = of('reality_save')[1]!.mark as RealityMark;
    assert.deepEqual([kind, words], ['arrow', 'táto priečka tu nie je']);
  });

  it('cancelling a mark lets the microphone go without its words', async () => {
    const ui = await on();
    await voice(ui);
    await drag(ui, [500, 250], [500, 250]);
    await hear('omyl');
    await click(ui.querySelector('[data-aim-reality-drop]'));
    assert.deepEqual(of('dictation_stop'), [{ discard: true }]);
    assert.equal(useReality.getState().hearing, null);
    assert.equal(of('reality_save').length, 0);
  });

  it('dictates the text for the whole building, saves it, and takes it back', async () => {
    layer = { ...layer!, text: 'Dvere sú drevené.' };
    const ui = await on();
    select(mic(ui, 'words', 'language'), 'cs');
    await settle();
    assert.deepEqual(of('dictation_start'), [{ language: 'cs' }]);
    said = spoken({ text: 'Okna jsou plastová.', rest: 'Okna jsou plastová.' });
    await click(mic(ui, 'words', 'done'));
    assert.deepEqual(of('reality_text'), [{ package_id: PKG, text: 'Dvere sú drevené. Okna jsou plastová.' }]);
    await click(mic(ui, 'words', 'undo'));
    assert.equal(layer!.text, 'Dvere sú drevené.');
  });

  it('closing the drawing while the building is dictated keeps the words', async () => {
    const ui = await on();
    await click(mic(ui, 'words', 'mic'));
    said = spoken({ text: 'Okná sú plastové.', rest: 'Okná sú plastové.' });
    cleanup();
    await settle();
    assert.deepEqual(of('reality_text'), [{ package_id: PKG, text: 'Okná sú plastové.' }]);
  });

  it('says why it does not listen and keeps what was heard; after a long silence it finishes by itself', async () => {
    const ui = await on();
    await voice(ui);
    await drag(ui, [500, 250], [500, 250]);
    await hear('tu je', 'not-allowed');
    assert.equal(value(ui, 'text'), 'tu je');
    assert.equal(ui.querySelector('[role="alert"]')!.textContent, text('micRefused'));
    await click(mic(ui, 'draft', 'mic'));
    said = spoken({ text: 'krb', rest: 'krb' });
    await hear('krb', 'idle');
    assert.equal(value(ui, 'text'), 'tu je krb');
    refuse = 'no';
    await click(mic(ui, 'draft', 'mic'));
    assert.equal(ui.querySelector('[role="alert"]')!.textContent, text('micFailed'));
  });

  it('the voice stays on beside any tool: the drawn shape keeps its kind and its words (AIM D-456)', async () => {
    const ui = await on();
    await voice(ui);
    for (const [kind, x] of [['rect', 100], ['ellipse', 400], ['cloud', 700]] as const) {
      await tool(ui, kind);
      await drag(ui, [x, 100], [x + 200, 200]);
      assert.equal(useReality.getState().hearing?.into, 'draft', kind);
      said = spoken({ kind: 'cross', text: `${kind} tu nie je`, rest: `${kind} tu nie je` });
      await click(mic(ui, 'draft', 'done'));
      assert.equal(ui.querySelector('[data-aim-reality-kind]'), null);
      await submit(ui);
      assert.equal(useReality.getState().voice, true);
    }
    assert.deepEqual(of('reality_save').map(({ mark: m }) => [(m as RealityMark).kind, (m as RealityMark).text, (m as RealityMark).points]), [
      ['rect', 'rect tu nie je', [{ x: 10, y: 20 }, { x: 30, y: 40 }]],
      ['ellipse', 'ellipse tu nie je', [{ x: 40, y: 20 }, { x: 60, y: 40 }]],
      ['cloud', 'cloud tu nie je', [{ x: 70, y: 20 }, { x: 90, y: 40 }]],
    ]);
    for (const [n, tag] of [[2, 'rect'], [3, 'ellipse'], [4, 'path']] as const) assert.ok(ui.querySelector(`[data-aim-reality-mark="new${n - 1}"] ${tag}`), tag);
    await voice(ui);
    await drag(ui, [100, 300], [300, 400]);
    assert.equal(useReality.getState().hearing, null, 'the tool stays, the voice is off');
    assert.equal(useReality.getState().draft?.kind, 'cloud');
  });

  it('the next stroke ends the sentence and nothing that was drawn is lost', async () => {
    const ui = await on();
    await voice(ui);
    await tool(ui, 'line');
    await drag(ui, [100, 100], [300, 100]);
    said = spoken({ kind: 'line', size_mm: 100, text: 'priečka 100 mm', rest: 'priečka' });
    await drag(ui, [100, 300], [300, 300]);
    assert.deepEqual(of('reality_save').map(({ mark: m }) => [(m as RealityMark).text, (m as RealityMark).size_mm]), [['priečka', 100]]);
    assert.equal(useReality.getState().draft?.points[0]!.y, 60);
    assert.equal(useReality.getState().hearing?.into, 'draft', 'and the new one listens');
    said = null;
    await tool(ui, 'arrow');
    await drag(ui, [500, 300], [400, 300]);
    await drag(ui, [600, 100], [700, 100]);
    assert.equal(ui.querySelector('[role="alert"]')!.textContent, text('needText'));
    assert.equal(of('reality_save').length, 2, 'the arrow without words is not saved');
    assert.ok(ui.querySelector('[data-aim-reality-mark="live"]'), 'and the next one waits on the drawing');
    type(ui.querySelector('[data-aim-reality-text]'), 'krb');
    await submit(ui);
    assert.equal(of('reality_save').length, 3);
    assert.deepEqual(useReality.getState().draft?.points[0], { x: 60, y: 20 });
  });

  it('asks about a denial that was probably misheard before the mark is saved', async () => {
    const as = spoken({ kind: 'cross', text: 'stôl tam nie je', rest: 'stôl tam nie je' });
    const doubt = { heard: 'mení', meant: 'nie je', as };
    const ui = await on();
    await voice(ui);
    said = spoken({ text: 'stôl tam mení', rest: 'stôl tam mení', doubt });
    await drag(ui, [100, 100], [300, 200]);
    await submit(ui);
    assert.equal(of('reality_save').length, 0, 'the person has not seen the words yet');
    assert.ok(ui.querySelector('[data-aim-reality-doubt]')!.textContent!.includes('mení'));
    await click(ui.querySelector('[data-aim-reality-denied]'));
    assert.deepEqual([value(ui, 'text'), value(ui, 'kind')], ['stôl tam nie je', 'cross']);
    await submit(ui);
    assert.deepEqual([(of('reality_save')[0]!.mark as RealityMark).kind, (of('reality_save')[0]!.mark as RealityMark).text], ['cross', 'stôl tam nie je']);
    await drag(ui, [500, 100], [700, 200]);
    await click(mic(ui, 'draft', 'done'));
    await drag(ui, [500, 300], [700, 400]);
    assert.equal(of('reality_save').length, 1, 'another stroke does not save it unanswered');
    await click(ui.querySelector('[data-aim-reality-heard]'));
    assert.equal(ui.querySelector('[data-aim-reality-doubt]'), null);
    assert.equal(value(ui, 'text'), 'stôl tam mení');
  });

  it('tells the host about the voice and is switched by it (AIM D-457)', async () => {
    const ui = await on();
    const set = async (state: boolean) => {
      act(() => { assert.ok(hostReply({ source: SOURCE, type: 'REALITY_VOICE_SET', on: state })); });
      await settle();
    };
    assert.deepEqual(told, ['off']);
    await set(true);
    await set(true);
    await tool(ui, 'rect');
    await drag(ui, [100, 100], [300, 200]);
    said = spoken({ text: 'stôl', rest: 'stôl' });
    await hear('stôl', 'taken');
    assert.equal(value(ui, 'text'), 'stôl', 'another page took the microphone, the words stay');
    assert.deepEqual(told, ['off', 'on', 'off']);
    await click(ui.querySelector('[data-aim-reality-close]'));
    assert.equal(told.at(-1), null);
    await set(true);
    assert.equal(useReality.getState().voice, false, 'a closed layer has no voice');
  });

  describe('a change from the marks (AIM D-462)', () => {
    const WALL = '2O2Fr$t4X7Zf8NOew3FNr1';
    const ROOM = '2O2Fr$t4X7Zf8NOew3FNr2';
    const link = (guid: string, label: string, x: number, w: number): DocLink => ({ x, y: 0.1, w, h: w, label, status: 'unique', targets: [{ guid, ref: label }], area: [[x, 0.1], [x + w, 0.1], [x + w, 0.1 + w]] });
    beforeEach(() => {
      change = { can_make: true, day: '2026-12-28', into: null };
      layer = { package_id: null, text: '', marks: [mark()], can_edit: true };
      useAimDocLinksStore.setState({ pages: new Map([[pageKey(DOC, 1), [link(WALL, 'W01', 0.1, 0.1), link(ROOM, 'R01', 0.05, 0.5)]]]) });
    });
    const need = (ui: ParentNode) => ui.querySelector('[role="alert"]')?.textContent;
    const box = (ui: ParentNode, guid: string) => ui.querySelector<HTMLInputElement>(`[data-aim-change-element="${guid}"]`)!;

    it('on a drawing of no package there is only the change; without the model the elements are only offered, one has to be chosen and a reason too', async () => {
      const ui = await on();
      for (const part of ['words', 'use']) assert.equal(ui.querySelector(`[data-aim-reality-${part}]`), null, part);
      await click(ui.querySelector('[data-aim-change-start]'));
      assert.deepEqual([box(ui, WALL).checked, box(ui, ROOM).checked], [false, false]);
      await submit(ui);
      assert.equal(need(ui), text('needElement'));
      await click(box(ui, WALL));
      await submit(ui);
      assert.equal(need(ui), text('needReason'));
      await click(ui.querySelector('[data-aim-change-reason="change"]'));
      assert.equal(ui.querySelector<HTMLInputElement>('[data-aim-change-day]')!.value, '2026-12-28');
      await click(box(ui, WALL));
      await submit(ui);
      assert.equal(need(ui), text('needElement'));
      assert.equal(of('change_create').length, 0);
      await click(box(ui, WALL));
      type(ui.querySelector('[data-aim-change-text]'), 'The partition was moved');
      await submit(ui);
      const [sentChange] = of('change_create');
      assert.deepEqual({ ...sentChange, marks: (sentChange!.marks as RealityMark[]).map((m) => m.id) },
        { document_id: DOC, marks: ['m1'], elements: [WALL], text: 'The partition was moved', reason: 'change', valid_from: '2026-12-28' });
      assert.equal(items(ui).length, 0, 'the mark is in the change now');
      const made = ui.querySelector('[data-aim-change-made]')!;
      assert.match(made.textContent!, /#12/);
      await click(made.querySelector('button'));
      assert.deepEqual(of('change_open'), [{ id: 't1' }]);
    });

    it('a day belongs only to something that was rebuilt, and a refusal keeps the marks and the words', async () => {
      const ui = await on();
      await click(ui.querySelector('[data-aim-change-start]'));
      await click(ui.querySelector('[data-aim-change-reason="defect"]'));
      assert.equal(ui.querySelector('[data-aim-change-day]'), null);
      await click(box(ui, WALL));
      type(ui.querySelector('[data-aim-change-text]'), 'Too narrow');
      refuse = 'You may only read.';
      await submit(ui);
      assert.equal(need(ui), refuse);
      assert.equal(ui.querySelector<HTMLTextAreaElement>('[data-aim-change-text]')!.value, 'Too narrow');
      refuse = null;
      await submit(ui);
      assert.equal(of('change_create')[1]!.valid_from, null);
    });

    it('a drawing of a package keeps the digitization, and a picked mark goes alone', async () => {
      layer = { package_id: PKG, text: '', marks: [mark(), mark({ id: 'm2', n: 2, text: 'Keep' })], can_edit: true };
      const ui = await on();
      assert.ok(ui.querySelector('[data-aim-reality-use]'));
      await click(items(ui)[1]!.querySelector('button'));
      await click(ui.querySelector('[data-aim-change-start]'));
      await click(ui.querySelector('[data-aim-change-reason="unknown"]'));
      await click(box(ui, WALL));
      await submit(ui);
      assert.deepEqual((of('change_create')[0]!.marks as RealityMark[]).map((m) => m.id), ['m2']);
      assert.equal(items(ui).length, 1);
    });

    it('who may not make changes has no button for it', async () => {
      change = { can_make: false, day: null, into: null };
      layer = { package_id: PKG, text: '', marks: [mark()], can_edit: true };
      assert.equal((await on()).querySelector('[data-aim-change-start]'), null);
    });

    it('the platform opens a drawing for a check on site: the layer is on and the drawing goes to that topic', async () => {
      change = { can_make: true, day: null, into: { id: 't9', ref: '#9' } };
      hostReply({ source: SOURCE, type: 'REALITY_DRAW', documentId: DOC });
      await settle();
      assert.equal(useReality.getState().on, false, 'it waits for the drawing');
      const ui = await open();
      await settle();
      assert.match(ui.querySelector('[data-aim-reality-into]')!.textContent!, /#9/);
      await click(ui.querySelector('[data-aim-change-start]'));
      assert.equal(ui.querySelector('[data-aim-change-text]'), null, 'the words are in the check');
      await submit(ui);
      assert.equal(need(ui), text('needReason'), 'the elements are those of the check, the reason nobody said yet');
    });

    it('a topic that says why it differs is not asked again', async () => {
      change = { can_make: true, day: '2026-12-28', into: { id: 't9', ref: '#9', reason: 'change' } };
      const ui = await on();
      await click(ui.querySelector('[data-aim-change-start]'));
      assert.equal(ui.querySelector('[data-aim-change-reason]'), null);
      await submit(ui);
      assert.equal(of('change_create').length, 1);
    });

    it('on a phone the way to the change stays above the drawing while the list is folded', async () => {
      const ui = await on();
      assert.equal(ui.querySelector('[data-aim-change-next]'), null);
      await act(async () => useViewerStore.setState({ isMobile: true, rightPanelCollapsed: true }));
      await click(ui.querySelector('[data-aim-change-next]'));
      assert.ok(useReality.getState().form);
      assert.equal(useViewerStore.getState().rightPanelCollapsed, false);
      await act(async () => useViewerStore.setState({ isMobile: false }));
    });

    it('dictates the words of the change', async () => {
      const ui = await on();
      await click(ui.querySelector('[data-aim-change-start]'));
      said = { kind: 'arrow', size_mm: null, text: 'moved by 40 cm', rest: 'moved by 40 cm' };
      await click(ui.querySelector('[data-aim-reality-dictate="change"] [data-aim-reality-mic]'));
      await click(ui.querySelector('[data-aim-reality-done]'));
      assert.equal(ui.querySelector<HTMLTextAreaElement>('[data-aim-change-text]')!.value, 'moved by 40 cm');
    });
  });
});
