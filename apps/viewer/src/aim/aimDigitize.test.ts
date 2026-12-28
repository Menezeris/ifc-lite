/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCE } from './bridge-core.js';
import { setIdsHostPost } from './idsHost.js';
import { activateIfSheet, agentPackageOf, decide, decideMany, handlePassportResult, openSheetFromHost, probeSheet, setActive, step, stopDigitize, tickWip, toggleDigitize, useAimDigitize, wipPhaseOf } from './aimDigitize.js';

const DOC = 'd1';
const cand = (id: string, confidence: number) => ({
  id, page: 1, kind: 'element', outline_pt: [10, 10], label: null, long_name: null, ifc_type: null, confidence, state: 'proposed',
});

/** A fake host: answers each request at once with `reply(action, payload)`. */
function host(reply: (action: string, payload: Record<string, unknown>) => { ok: boolean; data?: unknown; error?: string; code?: string }) {
  const sent: Array<{ action: string; payload: Record<string, unknown> }> = [];
  setIdsHostPost((msg) => {
    const { id, action, payload } = msg as { id: string; action: string; payload: Record<string, unknown> };
    sent.push({ action, payload });
    queueMicrotask(() => handlePassportResult({ source: SOURCE, type: 'PASSPORT_RESULT', id, ...reply(action, payload) }));
  });
  return sent;
}

const settle = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  stopDigitize();
  setIdsHostPost(null);
});

describe('lišta Digitalizácia (AIM D-292 F1)', () => {
  it('fáza rozpracovaného modelu ako v shelli', () => {
    assert.equal(wipPhaseOf(null), 'none');
    assert.equal(wipPhaseOf({ last: { status: 'applying' } }), 'building');
    assert.equal(wipPhaseOf({ last: { status: 'awaiting_confirmation' } }), 'review');
    assert.equal(wipPhaseOf({ last: { status: 'failed' } }), 'failed');
    assert.equal(wipPhaseOf({ last: { status: 'applied' }, built: { intake_id: 'i' } }), 'ready');
  });

  it('výkres sa zistí raz; dokument, ktorý nie je výkres, lištu nemá', async () => {
    const sent = host((action, p) => ({ ok: true, data: { sheet: p.document_id === DOC ? { id: DOC, name: '1NP', calibrated_pages: [1, 'x', 0] } : null } }));
    await probeSheet(DOC);
    await probeSheet(DOC);
    await probeSheet('other');
    assert.equal(sent.filter((s) => s.action === 'sheet').length, 2);
    assert.deepEqual(useAimDigitize.getState().sheets, { [DOC]: { kind: 'sheet', name: '1NP', calibrated: [1], siblings: [] }, other: { kind: 'none' } });
    // D-292: a drawing of the digitization opens in the digitization mode; switched off, it stays off.
    assert.equal(useAimDigitize.getState().activeDoc, DOC);
    assert.equal(useAimDigitize.getState().lastSheet, DOC);
    toggleDigitize();
    assert.equal(useAimDigitize.getState().activeDoc, null);
    toggleDigitize();
    assert.equal(useAimDigitize.getState().activeDoc, DOC);
    setActive(null);
  });

  it('Tab ide od najnižšej istoty, Enter potvrdí vybraný návrh a vyberie ďalší', async () => {
    let candidates = [cand('a1000000-0000-7000-8000-000000000001', 0.9), cand('a1000000-0000-7000-8000-000000000002', 0.2)];
    const sent = host((action, p) => {
      if (action === 'layers') return { ok: true, data: { candidates, nodes: [], findings: [] } };
      if (action === 'confirm') {
        candidates = candidates.filter((c) => c.id !== p.candidate_id);
        return { ok: true, data: {} };
      }
      return { ok: true, data: { state: { last: null, built: null } } };
    });
    setActive(DOC);
    await settle();
    await settle();
    step(1);
    assert.equal(useAimDigitize.getState().selected, 'a1000000-0000-7000-8000-000000000002');
    await decide('confirm');
    assert.deepEqual(sent.find((s) => s.action === 'confirm')?.payload, { document_id: DOC, candidate_id: 'a1000000-0000-7000-8000-000000000002' });
    assert.equal(useAimDigitize.getState().selected, 'a1000000-0000-7000-8000-000000000001');
    assert.deepEqual(useAimDigitize.getState().layers?.candidates.map((c) => c.id), ['a1000000-0000-7000-8000-000000000001']);
  });

  it('zamietnutie, ktoré AIM odmietne, ukáže chybu a návrh ostane', async () => {
    host((action) => (action === 'reject' ? { ok: false, error: 'Documents editor needed' }
      : action === 'layers' ? { ok: true, data: { candidates: [cand('a1000000-0000-7000-8000-000000000003', 0.5)], nodes: [], findings: [] } }
      : { ok: true, data: {} }));
    setActive(DOC);
    await settle();
    await settle();
    step(1);
    await decide('reject');
    assert.equal(useAimDigitize.getState().error, 'Documents editor needed');
    assert.equal(useAimDigitize.getState().selected, 'a1000000-0000-7000-8000-000000000003');
  });
  it('potvrdenie všetkých preskočí návrh rozhodnutý inde a ide ďalej (audit 24 Dec)', async () => {
    const sent = host((action, p) => {
      if (action === 'confirm' && p.candidate_id === 'a') return { ok: false, error: 'closed', code: 'proposal_closed' };
      if (action === 'confirm' && p.candidate_id === 'c') return { ok: false, error: 'spadlo' };
      return { ok: true, data: action === 'layers' ? { candidates: [], nodes: [] } : {} };
    });
    setActive(DOC);
    await settle();
    assert.equal(await decideMany(['a', 'b'], 'confirm'), 1);
    assert.equal(useAimDigitize.getState().error, null);
    // any other error still stops the rest
    assert.equal(await decideMany(['c', 'd'], 'confirm'), 0);
    assert.deepEqual(sent.filter((s) => s.action === 'confirm').map((s) => s.payload.candidate_id), ['a', 'b', 'c']);
    setActive(null);
  });

  it('nová verzia modelu načíta návrhy znova, rovnaká nie (audit 24 Dec)', async () => {
    let built = 'v1';
    const sent = host((action) => ({ ok: true, data: action === 'wip' ? { state: { built: { intake_id: built } } } : { candidates: [], nodes: [] } }));
    setActive(DOC);
    await settle();
    const reads = () => sent.filter((s) => s.action === 'layers').length;
    const before = reads();
    await tickWip();
    assert.equal(reads(), before);
    built = 'v2';
    await tickWip();
    assert.equal(reads(), before + 1);
    setActive(null);
  });

  it('výkres vpredu prevezme režim od iného výkresu, vypnutý nie (Samuel 20. 12.)', async () => {
    host((action) => (action === 'sheet' ? { ok: true, data: { sheet: { name: 'S' } } } : { ok: true, data: { candidates: [] } }));
    await probeSheet('a');
    assert.equal(useAimDigitize.getState().activeDoc, 'a');
    await probeSheet('b');
    assert.equal(useAimDigitize.getState().activeDoc, 'a');
    activateIfSheet('b');
    assert.equal(useAimDigitize.getState().activeDoc, 'b');
    toggleDigitize('b');
    activateIfSheet('b');
    assert.equal(useAimDigitize.getState().activeDoc, null);
  });

  it('a drawing of a package the agent builds has no digitizing by hand, and takes it off the ribbon (AIM D-444)', async () => {
    const sent = host((action, p) => ({ ok: true, data: action === 'sheet' ? { sheet: { name: 'S' }, ...(p.document_id === 'agent' ? { agent_package: 'pkg' } : {}) } : { candidates: [] } }));
    const doc = () => [useAimDigitize.getState().activeDoc, useAimDigitize.getState().lastSheet];
    await probeSheet('agent');
    assert.equal(agentPackageOf(useAimDigitize.getState().sheets.agent), 'pkg');
    assert.deepEqual(doc(), [null, null]);
    await openSheetFromHost('agent');
    toggleDigitize('agent');
    assert.deepEqual(doc(), [null, null]);
    assert.equal(sent.some((s) => s.action === 'layers' || s.action === 'wip'), false, 'no proposals are read for it');
    await probeSheet('hand');
    assert.equal(agentPackageOf(useAimDigitize.getState().sheets.hand), null);
    assert.deepEqual(doc(), ['hand', 'hand']);
    activateIfSheet('agent');
    assert.deepEqual(doc(), [null, null]);
    activateIfSheet('hand');
    assert.deepEqual(doc(), ['hand', 'hand']);
  });
});
