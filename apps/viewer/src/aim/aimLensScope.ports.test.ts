/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import assert from 'node:assert';
import { afterEach, describe, it } from 'node:test';

import { useViewerStore } from '../store/index.js';
import { withoutPorts } from './aimLensScope.js';

const TYPES: Record<number, string> = { 1: 'IfcDuctSegment', 2: 'IfcDistributionPort', 3: 'IfcDistributionPort' };
const model = { idOffset: 0, maxExpressId: 10, ifcDataStore: { entities: { getTypeName: (id: number) => TYPES[id] } } };

describe('withoutPorts', () => {
  const before = useViewerStore.getState().models;
  afterEach(() => useViewerStore.setState({ models: before }));

  it('a system counts its elements, not their ports; ports asked for alone stay', () => {
    useViewerStore.setState({ models: new Map([['vzt', model]]) as unknown as typeof before });
    assert.deepEqual([...withoutPorts(new Set([1, 2, 3]))], [1]);
    assert.deepEqual([...withoutPorts(new Set([2, 3]))], [2, 3]);
  });
});
