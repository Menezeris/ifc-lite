/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { BimContext } from '@ifc-lite/sdk';

import { useViewerStore, type ViewerState } from '../../store/index.js';
import { selectPickedGlobalId } from '../../components/viewer/viewport-selection.js';
import { registerAgentViewportHost, type AgentViewportHost } from '../../lib/agent-bridge/viewport-host.js';
import { runVisibilityCommand, type VisibilityDeps } from '../visibility-commands.js';
import { isInboundMessage, type InboundMessage } from '../bridge-protocol.js';
import { appliedSelection } from '../selectionSummary.js';

/** SELECT { at } (AIM D-422): the element is chosen among those the pick pass of the whole view returns. */
const ELEMENTS: Record<number, { type: string; x: number; y: number }> = {
  1: { type: 'IfcAirTerminal', x: 100, y: 50 },
  2: { type: 'IfcAirTerminal', x: 300, y: 250 },
  3: { type: 'IfcDuctSegment', x: 200, y: 290 },
  4: { type: 'IfcAirTerminal', x: 350, y: 280 },
};
let seen: number[] = [];
let rects: number[][] = [];
let issues: string[] = [];
let flown = 0;
let pending: Array<Promise<unknown>> = [];
let unregister = () => {};

const host = (over: Partial<{ width: number; streaming: boolean }> = {}) => ({
  canvas: { clientWidth: over.width ?? 400, clientHeight: 300 },
  getPickOptions: () => ({ isStreaming: over.streaming ?? false }),
  renderer: {
    pickRect: async (...rect: number[]) => { rects.push(rect.slice(0, 4)); return new Set(seen); },
    getScene: () => ({
      getEntityBoundingBox: (id: number) => id === 2 ? null : box(id),
      getInstancedEntityBounds: (id: number) => box(id),
    }),
    getCamera: () => ({ projectToScreen: (p: { x: number; y: number }) => ({ x: p.x, y: p.y }) }),
  },
}) as unknown as AgentViewportHost;
const box = (id: number) => {
  const e = ELEMENTS[id];
  return { min: { x: e.x - 5, y: e.y - 5, z: 0 }, max: { x: e.x + 5, y: e.y + 5, z: 2 } };
};

const bim = { viewer: { colorize: () => undefined, colorizeRgba: () => undefined, resetColors: () => undefined, flyTo: () => { flown++; } } } as unknown as BimContext;
const deps: VisibilityDeps = {
  resolveGuids: () => [],
  resolveSelector: () => [],
  selectPickedGlobalId,
  noteIssue: (t) => void issues.push(t),
  track: (p) => void pending.push(p),
  FOCUS_COLOR: '#f97316',
  FILTER_COLOR: '#ef4444',
};
const msg = (m: Record<string, unknown>) => ({ source: 'aim-bridge', ...m }) as unknown as InboundMessage;
const select = async (at: unknown) => {
  runVisibilityCommand(msg({ type: 'SELECT', at }), bim, deps);
  await Promise.all(pending);
  return useViewerStore.getState().selectedEntityId;
};

describe('SELECT at (AIM D-422)', () => {
  beforeEach(() => {
    seen = [1, 2, 3, 4]; rects = []; issues = []; flown = 0; pending = [];
    useViewerStore.setState({
      models: new Map([['m', {
        id: 'm', idOffset: 0, maxExpressId: 100_000, visible: true, geometryResult: { meshes: [] },
        ifcDataStore: { entities: { getTypeName: (id: number) => ELEMENTS[id]?.type, getGlobalId: (id: number) => `G${id}` } },
      }]]) as unknown as ViewerState['models'],
      ifcDataStore: null,
    });
    useViewerStore.getState().clearEntitySelection();
    unregister = registerAgentViewportHost(host());
  });
  afterEach(() => unregister());

  it('protocol: at stands alone', () => {
    assert.ok(isInboundMessage(msg({ type: 'SELECT', at: { place: 'bottom' } })));
    assert.equal(isInboundMessage(msg({ type: 'SELECT', at: 'bottom' })), false);
    assert.equal(isInboundMessage(msg({ type: 'SELECT', at: { place: 'bottom' }, guid: 'G1' })), false);
    assert.equal(isInboundMessage(msg({ type: 'SELECT', at: { place: 'bottom' }, visible: true })), false);
  });

  it('lowest outlet on the screen, not the duct below it; the camera stays', async () => {
    assert.equal(await select({ place: 'bottom', types: ['IfcAirTerminal'] }), 4);
    assert.deepEqual(rects, [[0, 0, 400, 300]]);
    assert.equal(flown, 0);
    assert.deepEqual(issues, []);
  });

  it('without a class any element; nth goes inwards (instanced bounds too)', async () => {
    assert.equal(await select({ place: 'bottom' }), 3);
    assert.equal(await select({ place: 'bottom', types: ['IfcAirTerminal'], nth: 2 }), 2);
  });

  it('a covered or hidden element is not in the pick pass, so it is not chosen', async () => {
    seen = [1, 2, 3];
    assert.equal(await select({ place: 'bottom', types: ['IfcAirTerminal'] }), 2);
  });

  it('nothing fitting: the selection stays and the issue says what is seen', async () => {
    assert.equal(await select({ place: 'left', types: ['IfcDoor'] }), null);
    assert.match(issues[0], /nie je vidieť IfcDoor.*IfcAirTerminal 3, IfcDuctSegment 1/);
    await select({ place: 'left', types: ['IfcAirTerminal'], nth: 9 });
    assert.match(issues[1], /len 3 vyhovujúcich/);
    seen = [];
    await select({ place: 'left' });
    assert.match(issues[2], /žiadny prvok/);
    await select({ place: 'under' });
    assert.match(issues[3], /neplatné at/);
  });

  it('the state after the command names a single selected element', () => {
    const items = ['A', 'B'].map((guid) => ({ guid, name: guid, ifc_type: 'IfcDoor', storey: null }));
    assert.deepEqual(appliedSelection({ count: 1, items: items.slice(0, 1) }), { selection_count: 1, selected: items[0] });
    assert.deepEqual(appliedSelection({ count: 2, items }), { selection_count: 2 });
    assert.deepEqual(appliedSelection({ count: 0, items: [] }), { selection_count: 0 });
  });

  it('a hidden 3D view or a model still loading is said', async () => {
    unregister();
    unregister = registerAgentViewportHost(host({ width: 0 }));
    await select({ place: 'top' });
    unregister();
    unregister = registerAgentViewportHost(host({ streaming: true }));
    await select({ place: 'top' });
    assert.deepEqual(issues, ['SELECT at: 3D pohľad nie je zobrazený', 'SELECT at: model sa ešte načítava, skús znova']);
    assert.deepEqual(rects, []);
  });
});
