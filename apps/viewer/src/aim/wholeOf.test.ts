/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import '../test/setup-dom.js';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { RelationshipType } from '@ifc-lite/data';
import { dispatchKeyboardDown, registerKeyboardCommand } from '../lib/commands/dispatcher.js';
import { useViewerStore } from '../store/index.js';
import { isInboundMessage } from './bridge-protocol.js';
import { toggleGlobalIdInSelection } from '../components/viewer/viewport-selection.js';
import { appliedSelection, summarizeSelection, type SelectedEntityInfo } from './selectionSummary.js';
import { queryViewState, type GuidHelpers } from './viewQueries.js';
import { selectedGlobalIds, tabSelectsWhole } from './selectWhole.js';
import { nextStep, partsOfWhole, wholeSteps, type WholeGraph } from './wholeOf.js';

// 1 storey > 10 curtain wall > 11 member, 12 plate; 20 duct (port 21) and 22 damper in systems 30 and 31; 40 zone with 20, in group 41; 50 loose wall
const TYPES: Record<number, string> = {
  1: 'IfcBuildingStorey', 10: 'IfcCurtainWall', 11: 'IfcMember', 12: 'IfcPlate', 20: 'IfcDuctSegment', 21: 'IfcDistributionPort',
  22: 'IfcDamper', 30: 'IfcDistributionSystem', 31: 'IfcSystem', 40: 'IfcZone', 41: 'IfcGroup', 50: 'IfcWall',
};
const AGGREGATES: [number, number][] = [[1, 10], [10, 11], [10, 12], [20, 21], [1, 50]];
const GROUPS: [number, number][] = [[30, 20], [30, 21], [30, 22], [31, 22], [40, 20], [41, 40]];
const graph: WholeGraph = {
  getRelated(id, type, direction) {
    const edges = type === RelationshipType.Aggregates ? AGGREGATES : type === RelationshipType.AssignsToGroup ? GROUPS : [];
    return direction === 'forward' ? edges.filter(([a]) => a === id).map(([, b]) => b) : edges.filter(([, b]) => b === id).map(([a]) => a);
  },
};
const typeOf = (id: number) => TYPES[id] ?? '';

describe('what a part belongs to', () => {
  it('goes from a member to its curtain wall and stops before the storey', () => {
    assert.deepEqual(wholeSteps(graph, typeOf, 11), [11, 10]);
    assert.deepEqual(wholeSteps(graph, typeOf, 50), [50]);
  });
  it('goes to every group whatever its class, then to the group of the group', () => {
    assert.deepEqual(wholeSteps(graph, typeOf, 20), [20, 30, 40, 41]);
    assert.deepEqual(wholeSteps(graph, typeOf, 22), [22, 30, 31]);
  });
  it('draws a whole by its parts, without ports', () => {
    assert.deepEqual(partsOfWhole(graph, typeOf, 10).sort(), [11, 12]);
    assert.deepEqual(partsOfWhole(graph, typeOf, 30).sort(), [20, 22]);
    assert.deepEqual(partsOfWhole(graph, typeOf, 20), []);
    assert.deepEqual(partsOfWhole(graph, typeOf, 41), [20]);
  });
  it('goes round and back', () => {
    assert.deepEqual([22, 30, 31].map((at) => nextStep([22, 30, 31], at, false)), [30, 31, 22]);
    assert.deepEqual([22, 30, 31].map((at) => nextStep([22, 30, 31], at, true)), [31, 22, 30]);
    assert.equal(nextStep([50], 50, false), null);
  });
});

describe('Tab in the view', () => {
  let off: (() => void) | undefined;
  afterEach(() => { off?.(); useViewerStore.getState().clearEntitySelection(); useViewerStore.setState({ ifcDataStore: null, selectedEntityIds: new Set() }); });
  const press = (shiftKey = false, target: EventTarget = document.body) => {
    const event = new window.KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true, bubbles: true });
    Object.defineProperty(event, 'target', { value: target });
    return { id: dispatchKeyboardDown(event), prevented: event.defaultPrevented };
  };
  const load = (picked: number | null) => {
    off = registerKeyboardCommand('selection.whole', tabSelectsWhole);
    const store = { relationships: graph, entities: { getTypeName: typeOf } };
    useViewerStore.setState({ ifcDataStore: store as never, activeTool: 'select', selectedEntityId: picked, selectedEntity: picked === null ? null : { modelId: 'legacy', expressId: picked } });
  };
  const state = () => useViewerStore.getState();

  it('selects the curtain wall with its parts lit, then the member again', () => {
    load(11);
    assert.equal(press().prevented, true);
    assert.equal(state().selectedEntity?.expressId, 10);
    assert.equal(state().selectedEntityId, 10);
    assert.deepEqual([...state().selectedEntityIds].sort(), [10, 11, 12]);
    assert.equal(state().selectedEntitiesSet.size, 0);
    press(true);
    assert.equal(state().selectedEntity?.expressId, 11);
    assert.equal(state().selectedEntityIds.size, 0);
  });
  it('tells the host one selected element, not the parts that are lit', () => {
    load(11);
    press();
    const g = { guidForEntity: (_models: unknown, ref: { expressId: number }) => `g${ref.expressId}`, sectionRenderBounds: () => null } as unknown as GuidHelpers;
    const { selection } = queryViewState(state(), g);
    assert.deepEqual([selection.count, selection.guids, selection.whole_parts], [1, ['g10'], 2]);
  });
  it('adds to the whole only what is clicked with Ctrl', () => {
    load(11);
    press();
    toggleGlobalIdInSelection(50);
    assert.deepEqual(selectedGlobalIds(state()), [10, 50]);
    assert.ok([11, 12, 50].every((id) => state().selectedEntityIds.has(id)));
  });
  it('keeps every element of a highlight that is no whole, and a part picked beside its whole', () => {
    load(11);
    useViewerStore.setState({ selectedEntityIds: new Set([11, 50]) });
    assert.deepEqual(selectedGlobalIds(state()), [11, 50]);
    useViewerStore.setState({ selectedEntityIds: new Set([10, 11]), selectedEntitiesSet: new Set(['legacy:10', 'legacy:11']) });
    assert.deepEqual(selectedGlobalIds(state()), [10, 11]);
  });
  it('leaves Tab to the page without a selection, on a button and in a field', () => {
    load(null);
    assert.equal(press().prevented, false);
    off?.();
    load(11);
    for (const tag of ['button', 'input']) assert.equal(press(false, document.createElement(tag)).prevented, false);
    assert.equal(state().selectedEntity?.expressId, 11);
  });
});

describe('the whole over the bridge', () => {
  const select = (rest: object) => isInboundMessage({ source: 'aim-bridge', type: 'SELECT', ...rest });
  it('takes an element or the current selection, nothing else beside it', () => {
    assert.equal(select({ whole: true }), true);
    assert.equal(select({ guid: 'a', whole: true }), true);
    assert.equal(select({ visible: true, whole: true }), false);
    assert.equal(select({ guid: 'a', whole: 'yes' }), false);
  });
  it('names the whole in the state after the command, not its parts', () => {
    const info = (guid: string): SelectedEntityInfo => ({ guid, name: guid, ifc_type: null, storey: null, model: null, parent: null });
    const reply = summarizeSelection([info('cw')], 2);
    const applied = appliedSelection(reply);
    assert.deepEqual([applied.selection_count, applied.selected?.guid, applied.whole_parts], [1, 'cw', 2]);
  });
});
