/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM D-405: the check of a model of the drawing agent in the viewer. The host is a fake that answers PASSPORT_REQUEST; what is tested is what the person
 * sees and what goes to the host: the button only while something waits, the remark under the name of the element, the list in place of Properties, a click
 * on another element, the paid start only from the dialog, and nothing left after the approval.
 */

import '@/test/setup-dom.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, render } from '@/test/render.js';
import { useViewerStore } from '@/store';
import { aimForkCheckEn } from '@/i18n/catalogues/aim-fork-check.en';
import { setIdsHostPost } from './idsHost.js';
import { handlePassportResult } from './aimDigitize.js';
import { SOURCE } from './bridge-core.js';
import { ConfirmDialogHost } from '@/components/ui/confirm-dialog';
import { rememberModelUrl, forgetModelUrl } from './modelUrls.js';
import { AimModelCheckSlot, AimCheckRemarkSlot, useCheckButton, useCheckHint } from './AimModelCheckSlot.js';
import { DocumentsRibbonTab } from './DocumentsRibbonTab.js';
import { useAimHostActions } from './aimHostActions.js';
import { AimAgentDrawing } from './AimAgentDrawing.js';
import { useAimDigitize } from './aimDigitize.js';
import { useReality, EMPTY_REALITY } from './realityLayerStore.js';
import { AimModelCheckPanel } from './AimModelCheckPanel.js';
import { AimCheckRemark, AimCheckRemarkMany } from './AimCheckRemark.js';
import { modelName, rangeText } from './AimCheckCorrection.js';
import { useModelCheck, type CheckPackage, type CheckRun, type CheckWaiting } from './aimModelCheckStore.js';
import { checkChanged, closeCheck, openCheck, setAnnounced, showElements, toggleCheck } from './aimModelCheck.js';
import { hostReply } from './hostReplies.js';
import { createModelsSetHandler, type ModelsSetBridge } from './modelsSetBridge.js';

const PKG = '0198a000-0000-7000-8000-0000000000a1';
const RUN = '0198a000-0000-7000-8000-0000000000b1';
const WALL = '1abcdefghijklmnopqrst$';
const DOOR = '2abcdefghijklmnopqrst$';
const URL = `https://host/api/agent/p/${RUN}/model.ifc`;
const text = (key: string, values: Record<string, unknown> = {}) =>
  Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), (aimForkCheckEn as Record<string, string>)[`aimFork.check.${key}`]!);

const waiting = (over: Partial<CheckWaiting> = {}): CheckWaiting => ({
  id: RUN, package_id: PKG, package: 'Building A', discipline: 'ARS', model: 'PASSPORT_02', beside: null, parent_id: null, status: 'review', open: 2, remarks: 0,
  can: { edit: true, build: true }, ...over,
});
const run = (over: Partial<CheckRun> = {}): CheckRun => ({
  id: RUN, parent_id: null, status: 'review', model: 'claude-opus-5-6', spent_usd: 0, progress: [], checks: {}, remarks: [], error: null, cancel_requested: false,
  documents: [{ id: 'doc', name: 'Section A.pdf' }], intake: null, created_at: '2026-12-27T00:00:00Z', started_at: null,
  questions: [
    { id: 'q1', text: 'What does the window open like?', kind: 'choice' },
    { id: 'q2', text: 'How thick is the wall?', guids: [WALL], options: [{ text: '300 mm', model: true }, { text: '380 mm', model: false }], source: [{ document_id: 'doc', page: 2, box: [0.1, 0.2, 0.3, 0.4] }] },
  ],
  ...over,
});

type Request = { id: string; action: string; payload: Record<string, unknown> };
let sent: Request[];
let list: CheckWaiting[];
let runs: CheckRun[];
let refuse: string | null;
let reality: CheckPackage['reality'];
let page: boolean | undefined;
const CHOICES = {
  models: ['claude-opus-5-6', 'claude-sonnet-5-6'],
  corrections: { 'claude-opus-5-6': { usd: [1.5, 3], minutes: [15, 25], measured: false }, 'claude-sonnet-5-6': { usd: [0.8, 1.5], minutes: [15, 25], measured: false } },
};

const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const of = (action: string) => sent.filter((r) => r.action === action).map((r) => r.payload);
const click = async (el: Element | null | undefined) => {
  assert.ok(el, 'the control is there');
  act(() => (el as HTMLElement).click());
  await settle();
};
const type = (el: HTMLTextAreaElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const button = (ui: ParentNode, label: string) => [...ui.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);

const GUIDS: Record<number, string> = { 1: WALL, 2: DOOR };
const model = {
  id: 'm1', name: 'draft.ifc', loadedAt: 1,
  ifcDataStore: { entities: {
    getGlobalId: (id: number) => GUIDS[id], getExpressIdByGlobalId: (g: string) => Number(Object.keys(GUIDS).find((k) => GUIDS[Number(k)] === g) ?? -1),
    getName: (id: number) => (id === 1 ? 'Wall 5' : ''), getTypeName: () => 'IfcDoor',
  } },
};
const select = (expressId: number) => act(() => useViewerStore.setState({ selectedEntity: { modelId: 'm1', expressId } }));

describe('the check of the agent model in the viewer (AIM D-405)', () => {
  beforeEach(async () => {
    sent = [];
    list = [waiting()];
    runs = [run()];
    refuse = null;
    reality = undefined;
    page = undefined;
    setIdsHostPost((msg: Record<string, unknown>) => {
      const r = msg as unknown as Request;
      sent.push(r);
      const data = r.action === 'check_list' ? { available: true, runs: list, page } : r.action === 'check_state' ? { available: true, choices: CHOICES, runs, reality } : { ok: true };
      const failed = refuse !== null && ['check_act', 'check_start'].includes(r.action);
      queueMicrotask(() => handlePassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id: r.id, ...(failed ? { ok: false, error: refuse } : { ok: true, data }) }));
    });
    useViewerStore.setState({ models: new Map([['m1', model]]) as never, selectedEntity: null });
    rememberModelUrl(URL, 'm1');
    setAnnounced(true);
    await settle();
  });
  afterEach(() => {
    cleanup();
    setAnnounced(false);
    setIdsHostPost(null);
    forgetModelUrl(URL);
    useViewerStore.setState({ models: new Map(), selectedEntity: null });
  });

  const day = (at: string) => new Date(at).toLocaleDateString('en');

  function Ribbon() {
    const b = useCheckButton();
    return <output>{b ? `${b.open}|${b.works}|${b.active}` : 'none'}</output>;
  }

  it('offers the button only while a finished model or a correction waits', async () => {
    const ui = render(<Ribbon />);
    assert.equal(ui.textContent, '2|false|false');
    list = [waiting({ status: 'running', open: 0 })];
    await act(() => checkChanged());
    assert.equal(ui.textContent, 'none', 'the first model of a package is not there to look at yet');
    list = [waiting({ status: 'running', parent_id: RUN, open: 0 })];
    await act(() => checkChanged());
    assert.equal(ui.textContent, '0|true|false');
    act(() => setAnnounced(false));
    assert.equal(ui.textContent, 'none');
  });

  it('writes a remark under the name of the element, with its GlobalId and name', async () => {
    select(1);
    const ui = render(<AimCheckRemark />);
    await settle();
    await click(ui.querySelector('[data-aim-check-add]'));
    type(ui.querySelector('textarea')!, ' It is brick ');
    // the words stay while the person looks at another element
    select(2);
    assert.equal(ui.querySelector('textarea'), null);
    select(1);
    assert.equal(ui.querySelector('textarea')!.value, ' It is brick ');
    runs = [run({ remarks: [{ id: 'r1', text: 'It is brick', guid: WALL, name: 'Wall 5' }] })];
    await click(button(ui, text('save')));
    assert.deepEqual(of('check_act'), [{ package_id: PKG, run_id: RUN, act: { action: 'remark', remarks: [{ text: 'It is brick', guid: WALL, name: 'Wall 5' }] } }]);
    assert.match(ui.textContent!, /It is brick/);
    assert.equal(ui.querySelector('textarea'), null);
    await click(button(ui, text('delete')));
    assert.deepEqual(of('check_act')[1]!.act, { action: 'remark', remarks: [{ id: 'r1', text: null }] });
  });

  it('keeps the words when the platform refuses them, and says why', async () => {
    select(2);
    const ui = render(<AimCheckRemark />);
    await click(ui.querySelector('[data-aim-check-add]'));
    type(ui.querySelector('textarea')!, 'Wider');
    refuse = 'No rights';
    await click(button(ui, text('save')));
    assert.equal(ui.querySelector('textarea')!.value, 'Wider');
    assert.match(ui.querySelector('[role=alert]')!.textContent!, /No rights/);
  });

  it('offers no remark for a model that does not wait, without the right, or while it is corrected', async () => {
    select(1);
    const ui = render(<AimCheckRemark />);
    await settle();
    assert.ok(ui.querySelector('[data-aim-check-add]'));
    list = [waiting({ can: { edit: false, build: false } })];
    await act(() => checkChanged());
    assert.equal(ui.textContent, '');
    list = [waiting({ id: 'other', parent_id: RUN, status: 'running' })];
    await act(() => checkChanged());
    assert.equal(ui.textContent, text('remarkLater'));
    list = [waiting({ id: 'other' })];
    await act(() => checkChanged());
    assert.equal(ui.textContent, '');
  });

  it('stands in place of Properties; a click on another element shows them with the way back to the question', async () => {
    const ui = render(<AimModelCheckSlot><p data-properties>props</p></AimModelCheckSlot>);
    assert.ok(ui.querySelector('[data-properties]'));
    await act(() => openCheck());
    await settle();
    assert.equal(ui.querySelector('[data-properties]'), null);
    assert.equal(of('check_show').length, 0, 'the model is in the scene already');
    await click(ui.querySelector('[data-aim-check-question="q2"] [data-aim-check-show]'));
    assert.deepEqual(of('check_show').at(-1), { model: `draft.${RUN}`, guids: [WALL] });
    select(1);
    assert.equal(ui.querySelector('[data-properties]'), null, 'what the list itself selected keeps the list');
    select(2);
    assert.ok(ui.querySelector('[data-properties]'));
    const back = ui.querySelector('[data-aim-check-back]')!;
    assert.equal(back.textContent, text('backTo', { n: 1 }), 'open questions are numbered before what the agent chose');
    await click(back);
    assert.equal(ui.querySelector('[data-properties]'), null);
    act(() => closeCheck());
    assert.ok(ui.querySelector('[data-properties]'));
  });

  it('answers with the option of the drawing, or with what the model has', async () => {
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    const options = ui.querySelectorAll('[data-aim-check-question="q2"] [data-aim-check-option]');
    await click(options[1]);
    await click(options[0]);
    assert.deepEqual(of('check_act').map((p) => (p.act as { answers: unknown[] }).answers[0]), [{ id: 'q2', verdict: 'fix', note: '380 mm' }, { id: 'q2', verdict: 'ok', note: '300 mm' }]);
    assert.match(ui.querySelector('[data-aim-check-approve]')!.textContent!, /open points/, 'open questions are said on the approval');
    assert.equal(ui.querySelector('[data-aim-check-correct]'), null);
  });

  it('starts the paid correction only from the dialog, with the model the person chose', async () => {
    runs = [run({ questions: [{ ...run().questions[1]!, answer: { verdict: 'fix', note: '380 mm' } }, run().questions[0]!], remarks: [{ id: 'r1', text: 'No ceiling' }] })];
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    const correct = ui.querySelector('[data-aim-check-correct]')!;
    assert.equal(correct.textContent, text('correct', { count: 2 }));
    await click(correct);
    assert.equal(of('check_start').length, 0);
    const dialog = document.querySelector('[data-aim-check-dialog]')!;
    assert.match(dialog.textContent!, /380 mm.*No ceiling/s);
    assert.match(dialog.textContent!, /Opus 5\.6.*1\.5 - 3 USD.*Sonnet 5\.6.*0\.8 - 1\.5 USD/s);
    await click(dialog.querySelector('input[value="claude-sonnet-5-6"]'));
    await click(dialog.querySelector('[data-aim-check-start]'));
    assert.deepEqual(of('check_start'), [{ package_id: PKG, run_id: RUN, model: 'claude-sonnet-5-6' }]);
    assert.equal(document.querySelector('[data-aim-check-dialog]'), null);
  });

  it('writes one remark on all the selected elements, and shows it with them again (D-411)', async () => {
    const both = new Set(['m1:1', 'm1:2']);
    act(() => useViewerStore.setState({ selectedEntitiesSet: both }));
    const ui = render(<AimCheckRemarkMany />);
    await settle();
    const add = ui.querySelector('[data-aim-check-add]');
    assert.equal(add?.textContent, text('remarkMany', { count: 2 }));
    await click(add);
    type(ui.querySelector('textarea')!, 'Brick');
    runs = [run({ remarks: [{ id: 'r1', text: 'Brick', guids: [WALL, DOOR] }, { id: 'r2', text: 'Only the wall', guid: WALL }] as CheckRun['remarks'] })];
    await click(button(ui, text('save')));
    const [act_] = of('check_act');
    assert.deepEqual((act_!.act as { remarks: unknown }).remarks, [{ text: 'Brick', guids: [WALL, DOOR], name: 'Wall 5 (+1)' }]);
    // a remark about the wall alone is not one about the two
    assert.ok(ui.textContent?.includes('Brick') && !ui.textContent.includes('Only the wall'));
    act(() => useViewerStore.setState({ selectedEntitiesSet: new Set(['other:1', 'other:2']) }));
    assert.equal(ui.textContent, '', 'a selection outside the model that waits has no remark');
    act(() => useViewerStore.setState({ selectedEntitiesSet: new Set() }));
  });

  it('says in the dialog which requests are worth a look, and takes the last words along (D-411)', async () => {
    const [q1, q2] = run().questions;
    runs = [run({
      questions: [{ ...q1!, answer: { verdict: 'fix', note: 'there are none' } }, { ...q2!, answer: { verdict: 'ok', note: '300 mm' } }],
      remarks: [{ id: 'r1', text: '180 mm', guids: [WALL, DOOR], name: 'Wall 5 (+1)' }, { id: 'r2', text: '200 mm', guid: WALL, name: 'Wall 5' }],
      hints: [{ kind: 'same', ids: ['r1', 'r2'] }, { kind: 'kept', ids: ['r1', 'q2'] }, { kind: 'unclear', ids: ['q1'] }],
    } as Partial<CheckRun>)];
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    type(ui.querySelector('[data-aim-check-more]')!, 'Black handles');
    await click(ui.querySelector('[data-aim-check-correct]'));
    assert.deepEqual((of('check_act')[0]!.act as { remarks: unknown }).remarks, [{ text: 'Black handles' }]);
    const dialog = document.querySelector('[data-aim-check-dialog]')!;
    assert.equal(dialog.querySelector('[data-aim-check-doubts]')?.textContent, text('hintTop', { numbers: '1, 2, 3' }));
    const said = (n: number) => [...dialog.querySelectorAll(`[data-aim-check-row="${n}"] [data-aim-check-hint]`)].map((x) => x.textContent);
    assert.deepEqual(said(1), [text('hintUnclear')]);
    assert.deepEqual(said(2), [text('hintSame', { numbers: '3' }), text('hintKept', { text: 'How thick is the wall? 300 mm' })]);
    assert.deepEqual(said(3), [text('hintSame', { numbers: '2' })]);
    assert.equal(of('check_start').length, 0);
  });

  it('shows what a correction changed, by its points and outside them, and the way back', async () => {
    const change = (guid: string, own: number[]) => ({ change: 'changed' as const, guid, class: 'IfcWall', name: 'Wall 5', storey: '1NP', fields: [{ key: 'bearing', from: true, to: false }], for: own });
    list = [waiting({ parent_id: 'before', open: 0 })];
    runs = [run({ parent_id: 'before', questions: [], checks: { compare: {
      points: [{ n: 1, note: 'Not load-bearing', state: 'done', said: '', changed: 1 }, { n: 2, note: 'No ceiling', state: 'not_done', said: 'Not found', changed: 0 }],
      changes: [change(WALL, [1]), change(DOOR, [])], outside: 1, more: 0,
    } } })];
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    assert.equal(ui.querySelector('[data-aim-check-tab]')!.getAttribute('data-aim-check-tab'), 'changes');
    assert.match(ui.querySelector('[data-aim-check-point="1"]')!.textContent!, /load-bearing: yes, now no/);
    assert.match(ui.querySelector('[data-aim-check-point="2"]')!.textContent!, new RegExp(text('pointNot')));
    assert.match(ui.querySelector('[data-aim-check-outside="1"]')!.textContent!, /Wall 5/);
    assert.ok(ui.querySelector('[data-aim-check-revert]'));
    assert.equal(ui.querySelector('[data-aim-check-approve]')!.hasAttribute('disabled'), false);
  });

  it('closes after the approval once the model is written, and puts it into the scene', async () => {
    list = [waiting({ open: 0 })];
    runs = [run({ questions: [] })];
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    list = [];
    runs = [run({ questions: [], status: 'approved', intake: { status: 'planning', error: null, applied_at: null } })];
    await click(ui.querySelector('[data-aim-check-approve]'));
    assert.equal(useModelCheck.getState().open, true);
    assert.match(ui.textContent!, new RegExp(text('statusSaving').slice(0, 20)));
    runs = [run({ questions: [], status: 'approved', intake: { status: 'applied', error: null, applied_at: '2026-12-27T01:00:00Z' } })];
    assert.equal(hostReply({ source: SOURCE, type: 'MODEL_CHECK_CHANGED' }), true);
    await settle();
    assert.equal(useModelCheck.getState().open, false);
    assert.deepEqual(of('check_show').at(-1), { model: 'PASSPORT_02', guids: [] });
  });

  it('approves with open points only after it said what they are (AIM D-414)', async () => {
    runs = [run({ questions: [{ id: 'q1', text: 'Brick?' }, { id: 'q2', text: 'Wide?', answer: { verdict: 'later', note: '' } }] })];
    const ui = render(<><AimModelCheckPanel /><ConfirmDialogHost /></>);
    await act(() => openCheck());
    await settle();
    await click(ui.querySelector('[data-aim-check-question=q1] [data-aim-check-later]'));
    assert.deepEqual(of('check_act'), [{ package_id: PKG, run_id: RUN, act: { action: 'answer', answers: [{ id: 'q1', verdict: 'later' }] } }]);
    assert.match(ui.querySelector('[data-aim-check-question=q2]')!.textContent!, new RegExp(text('answerLater')));
    const approve = ui.querySelector('[data-aim-check-approve]')!;
    assert.equal(approve.textContent, text('approveWithOpen', { count: 2 }));
    await click(approve);
    assert.equal(of('check_act').length, 1, 'nothing is approved by the first click');
    const dialog = document.querySelector('[role=alertdialog], [role=dialog]')!;
    assert.match(dialog.textContent!, new RegExp(`${text('statusOpen', { count: 1 })}\\. ${text('answerLater')}: 1\\.`));
    await click(button(dialog, text('approve')));
    assert.deepEqual(of('check_act').at(-1), { package_id: PKG, run_id: RUN, act: { action: 'approve', leave_open: true } });
  });

  it('does not leave open what the project would lose (AIM D-414)', async () => {
    runs = [run({ questions: [{ id: 'q1', code: 'rooms_gone', text: 'Room 1.02 would go.' }] })];
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    assert.equal(ui.querySelector('[data-aim-check-approve]')!.hasAttribute('disabled'), true);
    assert.equal(ui.querySelector('[data-aim-check-later]'), null);
  });

  it('keeps an approved model with open points at hand: the button, the list, a remark on its element, the correction (AIM D-414)', async () => {
    forgetModelUrl(URL);
    useViewerStore.setState({ models: new Map([['m1', { ...model, name: 'PASSPORT_02.ifc' }]]) as never });
    list = [waiting({ status: 'approved', open: 1, left: 3 })];
    runs = [run({ status: 'approved', intake: { status: 'applied', error: null, applied_at: '2026-12-27T01:00:00Z' }, remarks: [{ id: 'r1', text: 'Fixed window' }] })];
    await act(() => checkChanged());
    const ui = render(<><Ribbon /><AimModelCheckPanel /><AimCheckRemark /></>);
    assert.equal(ui.querySelector('output')!.textContent, '3|false|false');
    await act(() => openCheck());
    await settle();
    await act(() => checkChanged());
    assert.equal(useModelCheck.getState().open, true, 'a check opened on the approved model does not close by itself');
    assert.deepEqual(of('check_show'), [], 'the model is in the scene');
    assert.ok(ui.textContent!.includes(`${text('approvedOn', { date: day('2026-12-27T01:00:00Z') })} ${text('openLeft', { count: 3 })}`));
    assert.equal(ui.querySelector('[data-aim-check-approve]'), null);
    assert.equal(ui.querySelector('[data-aim-check-correct]')!.hasAttribute('disabled'), false);
    select(1);
    await settle();
    assert.ok(ui.querySelector('[data-aim-check-add]'));
  });

  const approvedRun = (over: Partial<CheckRun> = {}) => run({
    status: 'approved', intake: { status: 'applied', error: null, applied_at: '2026-12-27T12:00:00Z' }, questions: run().questions.map((q) => ({ ...q, answer: { verdict: 'ok' as const, note: '' } })), ...over,
  });

  it('an approved model with nothing open keeps the button without a number, says when it was approved and takes a remark for free (AIM D-419)', async () => {
    forgetModelUrl(URL);
    useViewerStore.setState({ models: new Map([['m1', { ...model, name: 'PASSPORT_02.ifc' }]]) as never });
    page = true;
    list = [waiting({ status: 'approved', open: 0, left: 0, approved_at: '2026-12-27T12:00:00Z' })];
    runs = [approvedRun()];
    reality = {};
    await act(() => checkChanged());
    const ui = render(<><Ribbon /><AimModelCheckPanel /><AimCheckRemark /></>);
    assert.equal(ui.querySelector('output')!.textContent, '0|false|false');
    await act(() => openCheck());
    await settle();
    assert.ok(ui.textContent!.includes(text('approvedOn', { date: day('2026-12-27T12:00:00Z') })));
    assert.equal(ui.querySelector('[data-aim-check-correct]') === null, true, 'nothing paid is offered');
    type(ui.querySelector('[data-aim-check-more]')!, ' No chimney ');
    await click(ui.querySelector('[data-aim-check-more-save]'));
    assert.deepEqual(of('check_act'), [{ package_id: PKG, run_id: RUN, act: { action: 'remark', remarks: [{ text: 'No chimney' }] } }]);
    assert.deepEqual(of('check_start'), []);
    await click(ui.querySelector(`[data-aim-check-page="PASSPORT_02"]`));
    assert.deepEqual(of('check_page'), [{ model: 'PASSPORT_02' }]);
    select(1);
    await settle();
    assert.ok(ui.querySelector('[data-aim-check-add]'), 'a remark on an element goes to the next correction');
  });

  it('opens a drawing of the package with the layer Reality in one click (AIM D-419)', async () => {
    useViewerStore.setState({ viewerDocuments: new Map([['doc', { documentId: 'doc', name: 'Section A.pdf' }]]) as never });
    list = [waiting({ status: 'approved', open: 0, left: 0 })];
    runs = [approvedRun()];
    reality = {};
    await act(() => checkChanged());
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    act(() => useModelCheck.setState({ tab: 'drawings' }));
    await click(ui.querySelector('[data-aim-check-reality="doc"]'));
    assert.deepEqual([useReality.getState().on, useViewerStore.getState().activeDocTabId], [true, 'doc']);
    act(() => { useReality.setState(EMPTY_REALITY, true); useViewerStore.setState({ viewerDocuments: new Map(), activeDocTabId: null }); });
  });

  it('leads from the remarks to drawing the reality, into the open drawing or the picked one (AIM D-444)', async () => {
    const drawing = (id: string) => [id, { documentId: id, name: `${id}.pdf` }] as const;
    useViewerStore.setState({ viewerDocuments: new Map([drawing('doc'), drawing('doc2')]) as never });
    list = [waiting({ status: 'approved', open: 0, left: 0 })];
    runs = [approvedRun({ documents: [{ id: 'doc', name: 'Section A' }, { id: 'doc2', name: 'Plan 1' }, { id: 'gone', name: 'Not here' }] })];
    reality = {};
    await act(() => checkChanged());
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    act(() => useViewerStore.setState({ activeDocTabId: 'doc2' }));
    const pick = ui.querySelector<HTMLSelectElement>('[data-aim-check-draw] select')!;
    assert.deepEqual([pick.value, [...pick.options].map((o) => o.value)], ['doc2', ['doc', 'doc2']]);
    act(() => { pick.value = 'doc'; pick.dispatchEvent(new Event('change', { bubbles: true })); });
    await click(ui.querySelector('[data-aim-check-draw-open]'));
    assert.deepEqual([useReality.getState().on, useViewerStore.getState().activeDocTabId], [true, 'doc']);
    act(() => { useReality.setState(EMPTY_REALITY, true); useViewerStore.setState({ viewerDocuments: new Map(), activeDocTabId: null }); });
  });

  it('over a drawing of the agent the ribbon has the way to the others and where the model stands, the layer Reality is only over the drawing (AIM D-444, D-458)', async () => {
    const siblings = [{ id: 'doc', name: 'Plan 1' }, { id: 'doc2', name: 'Section A' }].map((s) => ({ ...s, type: 'plan', sort: 0, proposed: 0 }));
    list = [waiting({ status: 'approved', open: 0, left: 0, approved_at: '2026-12-27T12:00:00Z' })];
    await act(() => checkChanged());
    act(() => {
      useAimDigitize.setState({ sheets: { doc: { kind: 'sheet', name: 'Plan 1', calibrated: [], agent: PKG, siblings: siblings as never } } });
      useReality.setState({ layers: { doc: { package_id: PKG, text: '', marks: [], can_edit: true } } });
    });
    const ui = render(<AimAgentDrawing docId="doc" packageId={PKG} />);
    assert.equal(ui.querySelector<HTMLSelectElement>('[data-aim-digitize-sheet-pick]')!.value, 'doc');
    assert.ok(ui.querySelector('[data-aim-agent-state="approved"]')!.textContent!.includes(day('2026-12-27T12:00:00Z')));
    assert.equal(ui.querySelector('[data-aim-agent-reality]') === null, true);
    act(() => { useReality.setState(EMPTY_REALITY, true); useAimDigitize.setState({ sheets: {} }); });
  });

  it('lists the runs of the project, the finished ones greyed, and leads each back to where it stands (AIM D-419)', async () => {
    page = true;
    const first = waiting({ id: '0198a000-0000-7000-8000-0000000000b4', package_id: '0198a000-0000-7000-8000-0000000000a4', package: 'Building D', model: 'PASSPORT_04', status: 'running', open: 0 });
    const done = waiting({ id: '0198a000-0000-7000-8000-0000000000b5', package_id: PKG, status: 'approved', open: 0, left: 0, created_at: '2026-12-26T12:00:00Z' });
    list = [done, first];
    runs = [approvedRun({ id: done.id })];
    await act(() => checkChanged());
    const ui = render(<><Ribbon /><AimModelCheckPanel /></>);
    assert.equal(ui.querySelector('output')!.textContent, '0|false|false');
    act(() => toggleCheck());
    await settle();
    const rows = [...ui.querySelectorAll('[data-aim-check-package]')];
    assert.deepEqual(rows.map((r) => r.getAttribute('data-aim-check-package')), [first.package_id, PKG], 'what works stands first');
    assert.ok(rows[1]!.textContent!.includes(`PASSPORT_02.ifc, ${text('runOf', { date: day('2026-12-26T12:00:00Z') })}`));
    await click(rows[0]);
    assert.deepEqual(of('check_page'), [{ model: 'PASSPORT_04' }], 'a first run has no model yet: its page');
    await click(rows[1]);
    assert.equal(useModelCheck.getState().packageId, PKG);
    assert.deepEqual(of('check_show'), [{ model: 'PASSPORT_02', guids: [] }], 'the picked model is loaded; a draft in the scene is not kept beside it');
  });

  it('is on the ribbon also without a run and without a model, and leads to where a new one begins (AIM D-419)', async () => {
    useViewerStore.setState({ models: new Map(), selectedEntity: null });
    list = [];
    page = true;
    await act(() => checkChanged());
    const ui = render(<><DocumentsRibbonTab /><AimModelCheckPanel /></>);
    await click(ui.querySelector('[data-ribbon-extension="aim-model-check"]'));
    assert.ok(ui.textContent!.includes(text('noRuns')));
    assert.equal(useViewerStore.getState().startFoldLifted.right, true, 'the folded column shows it');
    await click(ui.querySelector('[data-aim-check-page=""]'));
    assert.deepEqual(of('check_page'), [{}]);
    act(() => closeCheck());
    assert.equal(useViewerStore.getState().startFoldLifted.right, false);
    // the button of the steps does the same, so there is one
    act(() => useAimHostActions.setState({ digitization: true }));
    assert.deepEqual([...ui.querySelectorAll('[data-ribbon-extension="aim-model-check"], [data-ribbon-extension="aim-digitize-open"]')].map((b) => b.getAttribute('data-ribbon-extension')), ['aim-digitize-open']);
    act(() => useAimHostActions.setState({ digitization: false }));
    page = undefined;
    await act(() => checkChanged());
    assert.equal(ui.querySelector('[data-ribbon-extension="aim-model-check"]') === null, true, 'an older host has nothing behind the button');
  });

  it('shows the model before the correction while the agent works, and can stop it', async () => {
    list = [waiting({ id: 'fix', parent_id: 'before', status: 'running', beside: 'PASSPORT' })];
    runs = [run({ id: 'fix', parent_id: 'before', status: 'running', progress: [{ at: '', text: 'Changing walls' }], started_at: new Date().toISOString(), spent_usd: 0.62 })];
    await act(() => checkChanged());
    const ui = render(<AimModelCheckPanel />);
    await act(() => openCheck());
    await settle();
    assert.deepEqual(of('check_show'), [{ model: 'draft.before', guids: [], beside: 'PASSPORT' }]);
    assert.match(ui.querySelector('[data-aim-check-working]')!.textContent!, /Changing walls.*0\.62 \/ ~1\.5 - 3 USD/s);
    await click(ui.querySelector('[data-aim-check-stop]'));
    assert.deepEqual(of('check_act'), [{ package_id: PKG, run_id: 'fix', act: { action: 'cancel' } }]);
  });

  it('lets one be picked when more models wait and none is in the scene', async () => {
    const other = waiting({ id: '0198a000-0000-7000-8000-0000000000b2', package_id: '0198a000-0000-7000-8000-0000000000a2', package: 'Building B VZT', discipline: 'VZT', beside: 'PASSPORT_02' });
    list = [waiting({ id: '0198a000-0000-7000-8000-0000000000b3' }), other];
    await act(() => checkChanged());
    const ui = render(<AimModelCheckPanel />);
    act(() => toggleCheck());
    await settle();
    assert.equal(ui.querySelectorAll('[data-aim-check-package]').length, 2);
    assert.deepEqual([...ui.querySelectorAll('[data-aim-check-name]')].map((n) => n.textContent), [`${text('discipline.ARS')} Building A`, `${text('discipline.VZT')} Building B`], 'a model by its discipline, the package behind it (AIM D-444)');
    await click(ui.querySelector(`[data-aim-check-package="${other.package_id}"]`));
    assert.deepEqual(of('check_show'), [{ model: `draft.${other.id}`, guids: [], beside: 'PASSPORT_02' }]);
    assert.equal(useModelCheck.getState().packageId, other.package_id);
  });

  describe('the choice of the model (AIM D-458)', () => {
    const VZT = '0198a000-0000-7000-8000-0000000000a2';
    const FAR = '0198a000-0000-7000-8000-0000000000a3';
    const scene = (...names: string[]) => act(() => useViewerStore.setState({ models: new Map(names.map((name, i) => [`m${i + 1}`, { ...model, id: `m${i + 1}`, name }])) as never }));
    beforeEach(async () => {
      forgetModelUrl(URL);
      const approved = { status: 'approved', open: 0 } as const;
      list = [
        waiting({ ...approved, left: 3 }),
        waiting({ ...approved, id: 'v', package_id: VZT, package: 'Building A VZT', discipline: 'VZT', model: 'PASSPORT_03', beside: 'PASSPORT_02', left: 16 }),
        waiting({ ...approved, id: 'f', package_id: FAR, package: 'Building F', model: 'PASSPORT_04', left: 1 }),
      ];
      runs = [approvedRun()];
      scene('PASSPORT_02.ifc', 'PASSPORT_03.ifc');
      await act(() => checkChanged());
    });
    const chosen = (ui: ParentNode) => ui.querySelector('[data-aim-check-chosen] [data-aim-check-name]')!.textContent;
    const ars = `${text('discipline.ARS')} Building A`;
    const vzt = `${text('discipline.VZT')} Building A`;

    it('names the chosen model on top; the ones not in the scene are grey and one click loads them beside the others and shows them', async () => {
      const ui = render(<AimModelCheckPanel />);
      await act(() => openCheck());
      await settle();
      assert.equal(chosen(ui), ars);
      assert.deepEqual(of('check_show'), []);
      await click(ui.querySelector('[data-aim-check-chosen]'));
      const row = (id: string) => ui.querySelector(`[data-aim-check-package="${id}"]`)!;
      assert.deepEqual([PKG, VZT, FAR].map((id) => [row(id).getAttribute('data-aim-check-loaded'), row(id).getAttribute('aria-current'), row(id).querySelector('[data-aim-check-load]') !== null]),
        [['true', 'true', false], ['true', null, false], ['false', null, true]]);
      assert.ok(row(VZT).textContent!.includes(text('statusApprovedOpen', { count: 16 })), 'how much waits stands by each');
      await click(row(FAR));
      assert.deepEqual(of('check_show'), [{ model: 'PASSPORT_04', guids: [], add: true }]);
      assert.deepEqual([chosen(ui), useModelCheck.getState().loading], [`${text('discipline.ARS')} Building F`, FAR]);
      scene('PASSPORT_02.ifc', 'PASSPORT_03.ifc', 'PASSPORT_04.ifc');
      assert.deepEqual([useModelCheck.getState().current, useModelCheck.getState().loading], [FAR, null]);
    });

    it('stays on the chosen model when an element of another one is clicked, also after the panel was closed, and the element says whose it is', async () => {
      await act(() => openCheck(VZT));
      await settle();
      const ui = render(<AimCheckRemark />);
      select(1);
      await settle();
      assert.equal(useModelCheck.getState().packageId, VZT);
      assert.ok(ui.querySelector('[data-aim-check-elsewhere]')!.textContent!.includes(text('elsewhere', { model: ars })));
      act(() => closeCheck());
      assert.equal(ui.querySelector('[data-aim-check-elsewhere]') === null, true);
      await act(() => openCheck());
      assert.equal(useModelCheck.getState().packageId, VZT);
      await click(ui.querySelector('[data-aim-check-elsewhere] button'));
      assert.equal(useModelCheck.getState().packageId, PKG);
      scene('PASSPORT_03.ifc');
      act(() => closeCheck());
      await act(() => checkChanged());
      assert.equal(useModelCheck.getState().current, VZT, 'a model that left the scene is not the chosen one');
    });

    it('the number on the button is of the chosen model and the hint says so; without one it is the sum', async () => {
      const Hint = () => <p>{useCheckHint()}</p>;
      const ui = render(<><Ribbon /><Hint /></>);
      await act(() => openCheck(VZT));
      await settle();
      assert.equal(ui.querySelector('output')!.textContent, '16|false|true');
      assert.ok(ui.querySelector('p')!.textContent!.includes(`${text('hintChosen')} ${vzt} - ${text('openLeft', { count: 16 })}. ${text('hintOthers')} ${ars} - ${text('openLeft', { count: 3 })}; `));
      act(() => closeCheck());
      scene();
      assert.equal(ui.querySelector('output')!.textContent, '20|false|false');
      assert.ok(ui.querySelector('p')!.textContent!.includes(text('hintSum')));
    });

    it('words written for one model do not go to another', async () => {
      const ui = render(<AimModelCheckPanel />);
      await act(() => openCheck());
      await settle();
      type(ui.querySelector('[data-aim-check-more]')!, 'No chimney');
      await act(() => openCheck(VZT));
      await settle();
      assert.equal(ui.querySelector<HTMLTextAreaElement>('[data-aim-check-more]')!.value, '');
      await act(() => openCheck(PKG));
      await settle();
      assert.equal(ui.querySelector<HTMLTextAreaElement>('[data-aim-check-more]')!.value, 'No chimney');
    });

    it('the ribbon over a drawing follows the chosen model: its state on the drawings they share, its own drawings otherwise', async () => {
      const siblings = [{ id: 'd1', name: 'Plan 1' }, { id: 'd2', name: 'Section A' }].map((s) => ({ ...s, sheetType: 'plan', role: null, storey: null, proposed: 0 }));
      act(() => useAimDigitize.setState({ sheets: { d1: { kind: 'sheet', name: 'Plan 1', calibrated: [], agent: PKG, siblings } } }));
      const ui = render(<AimAgentDrawing docId="d1" packageId={PKG} />);
      const picker = () => ui.querySelector<HTMLSelectElement>('[data-aim-digitize-sheet-pick]')!;
      const state = () => ui.querySelector('[data-aim-agent-state]')!.textContent!;
      await act(() => openCheck(VZT));
      await settle();
      assert.ok(state().startsWith(vzt) && state().includes('16'), state());
      assert.equal(picker().value, 'd1');
      await act(() => openCheck(FAR));
      await settle();
      assert.equal(state(), text('drawingElsewhere', { model: ars }));
      assert.deepEqual([picker().value, [...picker().options].map((o) => o.value)], ['', ['', 'doc']]);
      act(() => useAimDigitize.setState({ sheets: {} }));
    });
  });

  it('does not ask a host without the check, and shows no remark slot', () => {
    act(() => setAnnounced(false));
    sent = [];
    const ui = render(<AimCheckRemarkSlot />);
    void showElements([WALL]);
    assert.equal(ui.textContent, '');
    assert.equal(sent.length, 0);
  });

  it('starts with the announcement of the host and ends with the connection', async () => {
    act(() => setAnnounced(false));
    const bridge = createModelsSetHandler({ post: () => undefined, onStart: () => undefined, onSettled: () => undefined, models: {}, autoload: {} } as unknown as ModelsSetBridge);
    const announce = (actions: string[]) => bridge.handle({ source: SOURCE, type: 'HOST_ACTIONS', actions });
    announce(['models']);
    await settle();
    assert.equal(useModelCheck.getState().announced, false);
    announce(['models', 'model_check']);
    await settle();
    assert.equal(useModelCheck.getState().waits.length, 1);
    bridge.dispose();
    await settle();
    assert.deepEqual([useModelCheck.getState().announced, useModelCheck.getState().waits.length], [false, 0]);
  });

  it('names models and prices as people read them', () => {
    assert.equal(modelName('claude-opus-5-6'), 'Opus 5.6');
    assert.equal(rangeText([1.5, 3], 'sk'), '1,5 - 3');
    assert.equal(rangeText([0.6], 'sk', 2), '0,60');
  });

  it('a correction takes the marks drawn over the drawings, and they alone do not stand in the way of the approval (AIM D-413)', async () => {
    runs = [run({ questions: [] })];
    reality = { news: [
      { name: '1NP, 1', note: 'No stairs', mark: { kind: 'cross' } },
      { name: '1NP, 2', note: '', mark: { kind: 'dim', size_mm: 900 } },
      { name: '1NP, 3', note: 'Wall', gone: true, mark: { kind: 'line' } },
      { note: 'Plasterboard' },
    ] };
    const ui = render(<AimModelCheckSlot><p>props</p></AimModelCheckSlot>);
    await act(() => openCheck());
    await settle();
    assert.equal((ui.querySelector('[data-aim-check-approve]') as HTMLButtonElement).disabled, false);
    assert.equal(ui.querySelector('[data-aim-check-approve]')!.textContent, text('approve'), 'marks are not open points of the model');
    await click(ui.querySelector('[data-aim-check-correct]'));
    const row = (n: number) => document.querySelector(`[data-aim-check-row="${n}"]`)!.textContent!;
    assert.match(row(1), /1NP, 1crossed out, it is not there: No stairs/);
    assert.match(row(2), /dimension, 900 mm/);
    assert.match(row(3), /No longer holds: Wall/);
    assert.match(row(4), /Plasterboard/);
    await click(document.querySelector('[data-aim-check-start]'));
    assert.equal(of('check_start').length, 1);
    runs = [run({ questions: [], remarks: [{ id: 'p', text: 'Fixed window' }] })];
    await act(() => checkChanged());
    await settle();
    assert.equal(ui.querySelector('[data-aim-check-approve]')!.textContent, text('approveWithOpen', { count: 1 }), 'only the remark would stay open (AIM D-414)');
  });
});
