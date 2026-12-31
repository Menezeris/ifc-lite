/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { BimContext, EntityRef } from '@ifc-lite/sdk';

import { useViewerStore, type ViewerState } from '../../store/index.js';
import { selectPickedGlobalId } from '../../components/viewer/viewport-selection.js';
import { runVisibilityCommand, type VisibilityDeps } from '../visibility-commands.js';
import type { InboundMessage } from '../bridge-protocol.js';
import { frameRefs } from '../frame-refs.js';
import { isShownByHost } from '../host-select-scene.js';
import { formFactorState } from '../../test/form-factor-state.js';

const COUNT = 300;
const GUIDS = Array.from({ length: COUNT }, (_, i) => `G${i}`);
const refOf = (guid: string): EntityRef => ({ modelId: 'm', expressId: 1000 + Number(guid.slice(1)) });

function seedModels(typeName: string): void {
  useViewerStore.setState({
    models: new Map([['m', {
      id: 'm', idOffset: 0, maxExpressId: 100_000,
      ifcDataStore: { entities: { getTypeName: () => typeName, getGlobalId: (id: number) => `G${id - 1000}` } },
    }]]) as unknown as ViewerState['models'],
    ifcDataStore: null,
  });
  useViewerStore.getState().clearEntitySelection();
}

interface Calls { colorize: unknown[][]; colorizeRgba: unknown[][]; resetColors: unknown[][] }

function fakeBim(calls: Calls): BimContext {
  return {
    viewer: {
      colorize: (...a: unknown[]) => { calls.colorize.push(a); },
      colorizeRgba: (...a: unknown[]) => { calls.colorizeRgba.push(a); },
      resetColors: (...a: unknown[]) => { calls.resetColors.push(a); },
      flyTo: () => undefined,
    },
  } as unknown as BimContext;
}

const deps: VisibilityDeps = {
  resolveGuids: (_models, guids) => guids.map(refOf),
  resolveSelector: () => [],
  selectPickedGlobalId,
  noteIssue: () => undefined,
  track: (p) => { void p.catch(() => undefined); },
  FOCUS_COLOR: '#f97316',
  FILTER_COLOR: '#ef4444',
};

const msg = (m: Record<string, unknown>) => ({ source: 'aim-bridge', ...m }) as unknown as InboundMessage;

describe('SELECT s mnohými prvkami (AIM #273)', () => {
  beforeEach(() => seedModels('IfcWall'));

  it('vyberie všetky prvky a store zapíše len pár ráz, nie stovky', () => {
    let writes = 0;
    const off = useViewerStore.subscribe(() => { writes++; });
    runVisibilityCommand(msg({ type: 'SELECT', guid: GUIDS[0], guids: GUIDS }), fakeBim({ colorize: [], colorizeRgba: [], resetColors: [] }), deps);
    off();
    const s = useViewerStore.getState();
    assert.equal(s.selectedEntityIds.size, COUNT);
    assert.equal(s.selectedEntitiesSet.size, COUNT);
    assert.ok(writes <= 10, `SELECT ${COUNT} prvkov zapísal store ${writes} x (rad Ctrl+klikov: ${COUNT * 4})`);
  });
});

describe('SELECT of another window of the platform (AIM D-434)', () => {
  const bim = (flights: number[]) => ({
    viewer: { colorize: () => undefined, colorizeRgba: () => undefined, resetColors: () => undefined, flyTo: () => { flights.push(1); } },
  }) as unknown as BimContext;
  beforeEach(() => {
    seedModels('IfcWall');
    useViewerStore.setState({ ...formFactorState(false), rightPanelCollapsed: true });
  });

  it('marks the elements, the camera and the panels stay', async () => {
    const flights: number[] = [];
    runVisibilityCommand(msg({ type: 'SELECT', guid: GUIDS[0], guids: GUIDS.slice(1, 3), still: true }), bim(flights), deps);
    await new Promise((done) => setTimeout(done));
    assert.equal(useViewerStore.getState().selectedEntityIds.size, 3);
    assert.equal(useViewerStore.getState().rightPanelCollapsed, true);
    assert.deepEqual(flights, []);
  });

  it('selects nothing when this window does not have the model', () => {
    const issues: string[] = [];
    const none = { ...deps, resolveGuids: () => [], noteIssue: (issue: string) => { issues.push(issue); } };
    runVisibilityCommand(msg({ type: 'SELECT', guid: GUIDS[0] }), bim([]), deps);
    assert.notEqual(useViewerStore.getState().selectedEntityId, null);
    runVisibilityCommand(msg({ type: 'SELECT', guid: 'other', still: true }), bim([]), none);
    assert.equal(useViewerStore.getState().selectedEntityId, null);
    assert.equal(useViewerStore.getState().selectedEntityIds.size, 0);
    assert.deepEqual(issues, []);
  });
});

describe('SELECT on a phone (AIM D-323)', () => {
  const calls = (): Calls => ({ colorize: [], colorizeRgba: [], resetColors: [] });
  beforeEach(() => {
    seedModels('IfcDoor');
    useViewerStore.setState({ ...formFactorState(true), rightPanelCollapsed: false });
  });

  it('leaves the 3D view uncovered until the user picks an element', () => {
    runVisibilityCommand(msg({ type: 'SELECT', guid: GUIDS[0] }), fakeBim(calls()), deps);
    assert.equal(useViewerStore.getState().rightPanelCollapsed, true);
    assert.equal(isShownByHost(useViewerStore.getState().selectedEntity), true);

    selectPickedGlobalId(refOf(GUIDS[1]).expressId);
    assert.equal(isShownByHost(useViewerStore.getState().selectedEntity), false);
  });

  it('opens the properties when the host asks for a part of them, and always on a desktop', () => {
    runVisibilityCommand(msg({ type: 'SELECT', guid: GUIDS[0], panel: { section: 'quantities' } }), fakeBim(calls()), deps);
    assert.equal(useViewerStore.getState().rightPanelCollapsed, false);

    useViewerStore.setState({ ...formFactorState(false), rightPanelCollapsed: true });
    runVisibilityCommand(msg({ type: 'SELECT', guid: GUIDS[0] }), fakeBim(calls()), deps);
    assert.equal(useViewerStore.getState().rightPanelCollapsed, false);
  });
});

describe('frameRefs of a hidden room (AIM D-323)', () => {
  it('flies only once the room is in the scene', async () => {
    seedModels('IfcSpace');
    let polls = 0;
    let drawn = false;
    const flights: boolean[] = [];
    const before = useViewerStore.getState().cameraCallbacks;
    useViewerStore.setState({ cameraCallbacks: { ...before, resolveHighlightIds: (ids: number[]) => (drawn ? ids : []) } });
    const bim = { viewer: { flyTo: () => { flights.push(drawn); } } } as unknown as BimContext;
    await frameRefs(bim, [refOf(GUIDS[0])], 'SELECT', assert.fail, async () => {
      polls += 1;
      drawn = polls >= 3;
    });
    useViewerStore.setState({ cameraCallbacks: before });
    assert.deepEqual(flights, [true]);
  });
});

describe('SELECT of a hidden element (AIM check 31 Dec, 11)', () => {
  beforeEach(() => seedModels('IfcDoor'));

  it('shows a hidden picked element and adds it to the isolation', () => {
    const shown: unknown[] = [];
    const isolated: unknown[] = [];
    const bim = {
      viewer: {
        colorize: () => undefined, colorizeRgba: () => undefined, resetColors: () => undefined, flyTo: () => undefined,
        show: (refs: unknown) => { shown.push(refs); },
        isolate: (refs: unknown) => { isolated.push(refs); },
      },
    } as unknown as BimContext;
    useViewerStore.setState({ hiddenEntities: new Set([1005]), isolatedEntities: new Set([1001]) });
    runVisibilityCommand(msg({ type: 'SELECT', guid: 'G5' }), bim, deps);
    assert.deepEqual(shown, [[refOf('G5')]]);
    assert.equal(isolated.length, 1);
    assert.deepEqual((isolated[0] as EntityRef[]).map((r) => r.expressId).sort(), [1001, 1005]);
  });

  it('leaves the view alone when the element is visible', () => {
    const calls: unknown[] = [];
    const bim = {
      viewer: {
        colorize: () => undefined, colorizeRgba: () => undefined, resetColors: () => undefined, flyTo: () => undefined,
        show: () => { calls.push('show'); }, isolate: () => { calls.push('isolate'); },
      },
    } as unknown as BimContext;
    useViewerStore.setState({ hiddenEntities: new Set(), isolatedEntities: new Set([1005]) });
    runVisibilityCommand(msg({ type: 'SELECT', guid: 'G5' }), bim, deps);
    assert.deepEqual(calls, []);
  });
});
