/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** AIM D-444: what left the AIM ribbon stands where it belongs. The switch of the derived relations is with them in Properties, the check of areas on Analyze. */

import '@/test/setup-dom.js';
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { cleanup, render } from '@/test/render.js';
import { RelationshipsCard } from '@/components/viewer/properties/RelationshipsCard.js';
import { AnalyzeTab } from '@/components/viewer/ribbon/tabs/AnalyzeTab.js';
import { useAimDerivationsStore } from './aimDerivationsStore.js';
import { useAimPanelStore } from './aimPanelStore.js';

/** The parts are lazy: waits until they are there, at most two seconds. */
const settle = (done: () => boolean = () => false, ms = 2000) => act(async () => { for (const end = Date.now() + ms; !done() && Date.now() < end;) await new Promise((r) => setTimeout(r, 10)); });
const relation = (ruleId: string) => ({
  ruleId, ruleName: ruleId, ifcRelation: null, direction: 'outgoing', role: null,
  other: { objectId: ruleId, guid: null, ref: ruleId, name: null, ifcType: null },
});

describe('what left the AIM ribbon (AIM D-444)', () => {
  afterEach(() => {
    cleanup();
    useAimDerivationsStore.getState().clear();
    useAimPanelStore.setState({ panel: { status: 'idle' }, embedded: false });
  });

  it('the derived relations keep their switch in Properties also when all of them are hidden', async () => {
    useAimPanelStore.setState({ panel: { status: 'ready', guid: 'g', data: { derivedRelations: [relation('a'), relation('b')], derivedTotal: 2 } as never } });
    const ui = render(<RelationshipsCard relationships={{ voids: [], fills: [], groups: [], connections: [] }} />);
    const rows = () => ui.querySelectorAll('[data-aim-derived]').length;
    await settle(() => rows() > 0);
    assert.equal(rows(), 2);
    assert.equal(ui.querySelector('[data-aim-relations-menu]') !== null, true);
    act(() => useAimDerivationsStore.getState().toggleRuleVisible('a'));
    assert.equal(rows(), 1);
    act(() => useAimDerivationsStore.getState().toggleRelationsVisible());
    assert.equal(rows(), 0);
    assert.equal(ui.querySelector('[data-aim-relations-menu]') !== null, true, 'the way back');
  });

  it('the check of areas is on Analyze, only in the AIM host', async () => {
    const ui = render(<AnalyzeTab />);
    const button = () => ui.querySelector('[data-ribbon-extension="aim-verify:menu"]') !== null;
    await settle(button, 100);
    assert.equal(button(), false);
    act(() => useAimPanelStore.setState({ embedded: true }));
    await settle(button);
    assert.equal(button(), true);
  });
});
